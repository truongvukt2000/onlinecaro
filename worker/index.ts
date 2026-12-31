import { DurableObject } from 'cloudflare:workers'
import {
  act,
  current,
  tick,
  view,
  spectator,
  type Action,
  type Entry,
  type Room,
} from '../src/game/swiss.ts'
import { advance, nextBot } from '../src/game/bots.ts'
import {
  addBot,
  alphabet,
  checkName,
  createRoom,
  dropPlayer,
  listing,
  peopleOnly,
  present,
  restartTournament,
  startTournament,
  viewerError,
  type Listing,
} from '../src/game/lobby.ts'
import type { Packet, Reply } from '../src/network/protocol.ts'
import { handleChat, type ChatPeer, type ChatLog } from '../src/game/chat.ts'

type Env = {
  ROOMS: DurableObjectNamespace<CaroRoom>
  LOBBY: DurableObjectNamespace<CaroLobby>
  ORIGINS: string
  EMPTY_SECONDS: string | number
}
type State = {
  room: Room
  keys: Record<string, string>
  hostGone?: number
  emptySince?: number
  listed?: { text: string; at: number }
}
type Seat = { code: string; create: boolean; id?: string; at?: number; chat?: ChatPeer }
const handover = 15000
const sweep = 60000 // between checks for connections that died without closing
const silence = 150000 // pages ping every 20 s, or every minute in the background
const relist = 5 * 60000 // a listed room repeats its entry, which otherwise runs out
const maxSockets = 40

const pick = (max: number) =>
  Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * max)
const secret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
const post = (ws: WebSocket, r: Reply) => {
  if (ws.readyState === WebSocket.READY_STATE_OPEN) ws.send(JSON.stringify(r))
}

// One object per room code. It may leave memory between moves: the room is in
// storage, each seat is attached to its socket, and one alarm covers the clocks.
export class CaroRoom extends DurableObject<Env> {
  private state?: State
  private alarmAt?: number
  private sweepAt = 0
  private lobby?: DurableObjectStub<CaroLobby>
  private rates = new WeakMap<WebSocket, { start: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.state = ctx.storage.kv.get<State>('state')
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  fetch(req: Request) {
    const url = new URL(req.url)
    const create = url.searchParams.has('create')
    const open = this.ctx.getWebSockets().length
    if (create && (this.state || open)) return new Response(null, { status: 409 })
    if (open >= maxSockets) return new Response('Room is full', { status: 503 })
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ code: url.pathname.slice(1), create } satisfies Seat)
    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 4096) return ws.close(1009, 'Too large')
    if (this.limited(ws)) return
    let msg: Packet
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    const seat = ws.deserializeAttachment() as Seat | null
    if (!seat) return
    if (msg?.type === 'enter' && !seat.id && msg.entry) this.enter(ws, seat, msg.entry)
    else if (msg?.type === 'action' && seat.id && msg.action) this.action(ws, seat.id, msg.action)
  }

  webSocketClose(ws: WebSocket) {
    this.gone(ws)
  }

  webSocketError(ws: WebSocket) {
    this.gone(ws)
  }

  async alarm(info?: AlarmInvocationInfo) {
    this.alarmAt = undefined
    const s = this.state
    if (!s) return
    const now = Date.now()
    let changed = false
    for (const ws of this.live().values()) {
      const { at } = ws.deserializeAttachment() as Seat
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)
      if (now - Math.max(at ?? now, ping?.getTime() ?? 0) < silence) continue
      ws.close(1001, 'silent')
      changed = true
    }
    if (!peopleOnly(this.live().keys()).length && now >= (s.emptySince ?? now) + this.grace)
      return this.wipe()
    // After a failed attempt the bots do without a search.
    if (advance(s.room, now, info?.isRetry ? 0 : undefined) || changed) this.commit()
    else this.save()
  }

  private get grace() {
    return (Number(this.env.EMPTY_SECONDS) || 120) * 1000
  }

  private limited(ws: WebSocket) {
    const now = Date.now()
    let r = this.rates.get(ws)
    if (!r || now - r.start >= 1000) this.rates.set(ws, (r = { start: now, count: 0 }))
    return ++r.count > 20
  }

  private live(except?: WebSocket) {
    const seats = new Map<string, WebSocket>()
    for (const ws of this.ctx.getWebSockets()) {
      const id = (ws.deserializeAttachment() as Seat | null)?.id
      if (id && ws !== except && ws.readyState === WebSocket.READY_STATE_OPEN) seats.set(id, ws)
    }
    return seats
  }

  private enter(ws: WebSocket, seat: Seat, e: Entry) {
    const reject = (message: string) => post(ws, { type: 'notice', message })
    let s = this.state
    if (!s && !seat.create)
      return reject('Không tìm thấy phòng. Kiểm tra mã mời hoặc tạo phòng mới.')
    let id: string
    if (e.watch === true) {
      const error = viewerError(s?.room, this.live().keys())
      if (!s || error) return reject(error || 'Không tìm thấy phòng.')
      id = 'watch:' + crypto.randomUUID()
    } else if (e.token) {
      if (!s || typeof e.token !== 'string') return reject('Phiên không hợp lệ.')
      const { keys } = s
      id = Object.keys(keys).find((k) => keys[k] === e.token) ?? ''
      if (!id) return reject('Phiên đã hết hạn. Hãy vào lại bằng mã phòng.')
      const old = this.live().get(id)
      if (old) this.dismiss(old)
    } else {
      let name: string
      try {
        name = checkName(e.name, s?.room)
      } catch (err) {
        return reject((err as Error).message)
      }
      if (!s) {
        const room = createRoom(seat.code, e)
        if (!room) return reject('Cấu hình không hợp lệ.')
        s = this.state = { room, keys: {} }
      }
      id = crypto.randomUUID()
      s.room.players.push({ id, name })
      s.keys[id] = secret()
    }
    const at = Date.now()
    ws.serializeAttachment({ code: s.room.code, create: false, id, at } satisfies Seat)
    if (!spectator(id)) post(ws, { type: 'ticket', code: s.room.code, token: s.keys[id]! })
    tick(s.room, at)
    this.commit()
  }

  private action(ws: WebSocket, id: string, a: Action) {
    const s = this.state
    if (!s) return
    const { room } = s
    const now = Date.now()
    const reject = (message: string) => post(ws, { type: 'notice', message })
    if (a.type === 'chat') {
      if (tick(room, now)) this.commit()
      const seat = ws.deserializeAttachment() as Seat
      // Keep chat out of game snapshots. A hibernating socket keeps its subscription.
      const kv = this.ctx.storage.kv
      const event = handleChat(
        room,
        id,
        a,
        (seat.chat ??= {}),
        {
          get: (table) => kv.get<ChatLog>('chat:' + table),
          set: (table, log) => kv.put('chat:' + table, log),
        },
        now,
      )
      if (event.kind !== 'error') ws.serializeAttachment(seat)
      if (event.kind !== 'line') return post(ws, { type: 'chat', event })
      for (const target of this.ctx.getWebSockets()) {
        const other = target.deserializeAttachment() as Seat | null
        if (other?.chat?.channel === event.channel) post(target, { type: 'chat', event })
      }
      return
    }
    if (spectator(id)) {
      if (a.type !== 'leave') return reject('Khán giả chỉ được xem và chat.')
      this.dismiss(ws)
      return this.commit()
    }
    if (tick(room, now)) this.commit()
    if (a.type === 'leave') return this.remove(id)
    if (
      a.type === 'restart' &&
      restartTournament(room, id, peopleOnly(this.live().keys()), a.edition)
    )
      return this.commit()
    if (room.players[0]?.id === id && !room.rounds.length) {
      if (a.type === 'remove' && a.id !== id && room.players.some((p) => p.id === a.id))
        return this.remove(a.id)
      if (a.type === 'bot') {
        if (!addBot(room, a.level, crypto.randomUUID())) return reject('Phòng đã đủ 16 chỗ.')
        return this.commit()
      }
      if (a.type === 'start') {
        const online = present(room, this.live().keys()).length
        if (!startTournament(room, a.limit, online, now, pick))
          return reject('Cần đủ người kết nối và số vòng hợp lệ.')
        return this.commit()
      }
    }
    if (!act(room, id, a, now)) return reject('Thao tác không hợp lệ hoặc đã qua lượt.')
    this.commit()
  }

  private dismiss(ws: WebSocket) {
    post(ws, { type: 'left' })
    ws.serializeAttachment(null)
    ws.close(1000, 'left')
  }

  private remove(id: string) {
    const s = this.state!
    const ws = this.live().get(id)
    if (ws) this.dismiss(ws)
    if (!s.room.rounds.length) {
      delete s.keys[id]
      if (!dropPlayer(s.room, id)) return this.wipe()
    }
    this.commit()
  }

  private gone(ws: WebSocket) {
    const id = (ws.deserializeAttachment() as Seat | null)?.id
    if (id && this.state) this.commit(ws)
  }

  private commit(except?: WebSocket) {
    const s = this.state!
    this.save(except)
    const live = this.live(except)
    const online = present(s.room, live.keys())
    const viewers = live.size - peopleOnly(live.keys()).length
    const now = Date.now()
    for (const [me, ws] of live)
      post(ws, { type: 'state', snapshot: { room: view(s.room, me), online, me, now, viewers } })
  }

  private save(except?: WebSocket) {
    const s = this.state!
    const { room } = s
    const now = Date.now()
    const live = new Set(peopleOnly(this.live(except).keys()))
    const times = [nextBot(room)]
    if (live.size) {
      delete s.emptySince
      if (this.sweepAt <= now) this.sweepAt = now + sweep
      times.push(this.sweepAt)
    } else times.push((s.emptySince ??= now) + this.grace)
    if (room.rounds.length) {
      delete s.hostGone
      if (room.nextAt) times.push(room.nextAt)
      else if (!room.finished)
        for (const m of current(room)!.games) if (!m.result) times.push(m.deadline)
    } else {
      if (live.has(room.players[0]!.id)) delete s.hostGone
      else {
        s.hostGone ??= now
        if (now < s.hostGone + handover) times.push(s.hostGone + handover)
        else {
          const i = room.players.findIndex((p) => live.has(p.id))
          if (i > 0) {
            room.players.unshift(...room.players.splice(i, 1))
            return this.commit(except)
          }
        }
      }
    }
    this.announce(listing(room, live.size))
    this.ctx.storage.kv.put('state', s)
    const at = Math.min(...times)
    if (at !== this.alarmAt) {
      this.alarmAt = at
      void this.ctx.storage.setAlarm(at)
    }
  }

  // Keep the list of rooms in step. A failed call is repeated with the next change or sweep.
  private announce(entry?: Listing) {
    const s = this.state!
    const now = Date.now()
    const text = entry ? JSON.stringify(entry) : ''
    if (text === (s.listed?.text ?? '') && (!entry || now < s.listed!.at + relist)) return
    s.listed = { text, at: now }
    this.lobby ??= this.env.LOBBY.getByName('all')
    this.lobby.put(s.room.code, entry).catch(() => {
      this.lobby = undefined
      s.listed = { text: '?', at: 0 }
    })
  }

  private async wipe() {
    for (const ws of this.live().values()) this.dismiss(ws)
    this.announce()
    this.state = undefined
    this.alarmAt = undefined
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }
}

// The list of open rooms, one row each. A room that could not say goodbye runs out.
export class CaroLobby extends DurableObject<Env> {
  put(code: string, entry?: Listing) {
    if (entry) this.ctx.storage.kv.put(code, { entry, at: Date.now() })
    else this.ctx.storage.kv.delete(code)
  }

  list() {
    const old = Date.now() - 2 * relist - sweep
    const list: Listing[] = []
    for (const [code, row] of [...this.ctx.storage.kv.list<{ entry: Listing; at: number }>()])
      if (row.at > old) list.push(row.entry)
      else this.ctx.storage.kv.delete(code)
    return list
  }
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url)
    if (pathname === '/') return new Response('Caro 3D rooms\n')
    const origin = req.headers.get('Origin')
    if (origin && !env.ORIGINS.split(',').includes(origin))
      return new Response('Origin not allowed', { status: 403 })
    if (pathname === '/rooms' && req.method === 'GET') {
      const headers: Record<string, string> = { 'Cache-Control': 'no-store', Vary: 'Origin' }
      if (origin) headers['Access-Control-Allow-Origin'] = origin
      return Response.json(await env.LOBBY.getByName('all').list(), { headers })
    }
    const path = /^\/ws(?:\/([A-Z2-9]{6}))?$/.exec(pathname)
    if (!path) return new Response('Not found', { status: 404 })
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('Expected a WebSocket', { status: 426 })
    const visit = (code: string, query = '') =>
      env.ROOMS.getByName(code).fetch(new Request('https://room/' + code + query, req))
    if (path[1]) return visit(path[1])
    for (let i = 0; i < 5; i++) {
      const code = Array.from({ length: 6 }, () => alphabet[pick(alphabet.length)]).join('')
      const res = await visit(code, '?create')
      if (res.status !== 409) return res
    }
    return new Response('Try again', { status: 503 })
  },
} satisfies ExportedHandler<Env>
