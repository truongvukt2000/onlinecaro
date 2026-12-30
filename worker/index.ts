import { DurableObject } from 'cloudflare:workers'
import { act, current, tick, view, type Action, type Entry, type Room } from '../src/game/swiss.ts'
import { alphabet, checkName, startTournament } from '../src/game/lobby.ts'
import type { Packet, Reply } from '../src/network/protocol.ts'

type Env = { ROOMS: DurableObjectNamespace<CaroRoom>; ORIGINS: string }
type State = { room: Room; keys: Record<string, string>; updated: number; hostGone?: number }
type Seat = { code: string; create: boolean; id?: string }
const expiry = 24 * 60 * 60 * 1000
const handover = 15000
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
    const seat = ws.deserializeAttachment() as Seat
    if (msg?.type === 'enter' && !seat.id && msg.entry) this.enter(ws, seat, msg.entry)
    else if (msg?.type === 'action' && seat.id && msg.action) this.action(ws, seat.id, msg.action)
  }

  webSocketClose(ws: WebSocket) {
    this.gone(ws)
  }

  webSocketError(ws: WebSocket) {
    this.gone(ws)
  }

  async alarm() {
    this.alarmAt = undefined
    const s = this.state
    if (!s) return
    const now = Date.now()
    if (now >= s.updated + expiry && !this.live().size) return this.wipe()
    if (tick(s.room, now)) this.commit()
    else this.save()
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
    if (e.token) {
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
        if (!['five', 'free'].includes(e.rule) || ![30, 60, 90].includes(e.seconds))
          return reject('Cấu hình không hợp lệ.')
        const room: Room = {
          code: seat.code,
          rule: e.rule,
          seconds: e.seconds,
          players: [],
          rounds: [],
          limit: 0,
          finished: false,
        }
        s = this.state = { room, keys: {}, updated: 0 }
      }
      id = crypto.randomUUID()
      s.room.players.push({ id, name })
      s.keys[id] = secret()
    }
    ws.serializeAttachment({ code: s.room.code, create: false, id } satisfies Seat)
    post(ws, { type: 'ticket', code: s.room.code, token: s.keys[id]! })
    tick(s.room, Date.now())
    this.commit()
  }

  private action(ws: WebSocket, id: string, a: Action) {
    const s = this.state
    if (!s) return
    const { room } = s
    const now = Date.now()
    const reject = (message: string) => post(ws, { type: 'notice', message })
    if (tick(room, now)) this.commit()
    if (a.type === 'leave') return this.remove(id)
    if (room.players[0]?.id === id && !room.rounds.length) {
      if (a.type === 'remove' && a.id !== id && room.players.some((p) => p.id === a.id))
        return this.remove(a.id)
      if (a.type === 'start') {
        if (!startTournament(room, a.limit, this.live().size, now, pick))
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
      s.room.players = s.room.players.filter((p) => p.id !== id)
      if (!s.room.players.length) return this.wipe()
    }
    this.commit()
  }

  private gone(ws: WebSocket) {
    const id = (ws.deserializeAttachment() as Seat | null)?.id
    if (id && this.state) this.commit(ws)
  }

  private commit(except?: WebSocket) {
    const s = this.state!
    s.updated = Date.now()
    this.save(except)
    const live = this.live(except)
    const online = [...live.keys()]
    const now = Date.now()
    for (const [me, ws] of live)
      post(ws, { type: 'state', snapshot: { room: view(s.room, me), online, me, now } })
  }

  private save(except?: WebSocket) {
    const s = this.state!
    const { room } = s
    const now = Date.now()
    const times: number[] = []
    if (room.rounds.length) {
      delete s.hostGone
      if (room.nextAt) times.push(room.nextAt)
      else if (!room.finished)
        for (const m of current(room)!.games) if (!m.result) times.push(m.deadline)
    } else {
      const live = this.live(except)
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
    if (now >= s.updated + expiry) s.updated = now
    times.push(s.updated + expiry)
    this.ctx.storage.kv.put('state', s)
    const at = Math.min(...times)
    if (at !== this.alarmAt) {
      this.alarmAt = at
      void this.ctx.storage.setAlarm(at)
    }
  }

  private async wipe() {
    this.state = undefined
    this.alarmAt = undefined
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url)
    if (pathname === '/') return new Response('Caro 3D rooms\n')
    const path = /^\/ws(?:\/([A-Z2-9]{6}))?$/.exec(pathname)
    if (!path) return new Response('Not found', { status: 404 })
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('Expected a WebSocket', { status: 426 })
    const origin = req.headers.get('Origin')
    if (origin && !env.ORIGINS.split(',').includes(origin))
      return new Response('Origin not allowed', { status: 403 })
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
