import { Peer, type DataConnection } from 'peerjs'
import { act, tick, view, spectator, type Room, type Action, type Entry } from '../game/swiss'
import {
  addBot,
  alphabet,
  checkName,
  createRoom,
  dropPlayer,
  present,
  startTournament,
  viewerError,
  restartTournament,
} from '../game/lobby'
import { advance } from '../game/bots'
import { handleChat, type ChatLog, type ChatPeer } from '../game/chat'
import type { Link, Packet, Reply, Sink } from './protocol'

type Saved = { owner: string; room: Room; keys: Record<string, string> }
const pick = (max: number) =>
  Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * max)
const roomId = (code: string) => 'onlinecaro-v1-' + code
const key = (code: string) => 'caro-host-' + code

// Only the host holds the roster of private reconnect tickets.
function hostGame(data: Saved, local: Sink) {
  const { room, keys, owner } = data
  const channels = new Map<string, DataConnection>()
  const chat = new Map<number, ChatLog>()
  const listeners = new Map<string, ChatPeer>()
  function broadcast() {
    const online = present(room, [owner, ...channels.keys()])
    const viewers = [...channels.keys()].filter(spectator).length
    try {
      localStorage.setItem(key(room.code), JSON.stringify(data))
    } catch {
      /* this session only */
    }
    const now = Date.now()
    for (const [me, c] of channels)
      if (c.open)
        c.send({ type: 'state', snapshot: { room: view(room, me), online, me, now, viewers } })
    const mine = structuredClone(view(room, owner))
    local({ type: 'state', snapshot: { room: mine, online, me: owner, now, viewers } })
  }
  function update() {
    if (advance(room, Date.now())) broadcast()
  }
  function remove(id: string) {
    listeners.delete(id)
    const channel = channels.get(id)
    channel?.send({ type: 'left' })
    channels.delete(id)
    if (!room.rounds.length && !spectator(id)) {
      dropPlayer(room, id)
      delete keys[id]
    }
    broadcast()
  }
  function action(id: string, a: Action, reply: Sink) {
    if (a.type === 'chat') {
      update()
      const peer = listeners.get(id) ?? {}
      listeners.set(id, peer)
      const event = handleChat(room, id, a, peer, chat, Date.now())
      const packet: Reply = { type: 'chat', event }
      if (event.kind !== 'line') return reply(packet)
      for (const [to, target] of listeners) {
        if (target.channel !== event.channel) continue
        if (to === owner) local(packet)
        else {
          const target = channels.get(to)
          if (target?.open) target.send(packet)
        }
      }
      return
    }
    if (spectator(id)) {
      if (a.type === 'leave') return remove(id)
      return reply({ type: 'notice', message: 'Khán giả chỉ được xem và chat.' })
    }
    update()
    if (a.type === 'restart' && restartTournament(room, id, [owner, ...channels.keys()], a.edition))
      return broadcast()
    if (id === owner && !room.rounds.length) {
      if (a.type === 'start') {
        const online = present(room, [owner, ...channels.keys()]).length
        if (startTournament(room, a.limit, online, Date.now(), pick)) {
          broadcast()
          return
        }
      } else if (a.type === 'bot') {
        if (addBot(room, a.level, crypto.randomUUID())) {
          broadcast()
          return
        }
      } else if (a.type === 'remove' && a.id !== owner && room.players.some((p) => p.id === a.id)) {
        remove(a.id)
        return
      }
    }
    if (a.type === 'leave' && id !== owner) {
      remove(id)
      return
    }
    if (act(room, id, a, Date.now())) broadcast()
    else reply({ type: 'notice', message: 'Thao tác không hợp lệ hoặc đã qua lượt.' })
  }
  function accept(c: DataConnection) {
    let id = '',
      last = 0,
      count = 0
    const reply: Sink = (r) => c.send(r)
    c.on('data', (raw) => {
      const msg = raw as Packet
      if (!msg || !c.open) return
      if (Date.now() - last >= 1000) {
        last = Date.now()
        count = 0
      }
      if (++count > 20) return
      if (id) {
        if (channels.get(id) === c && msg.type === 'action' && msg.action)
          action(id, msg.action, reply)
        return
      }
      if (msg.type !== 'enter' || msg.entry?.code !== room.code) return
      const e = msg.entry
      if (e.watch === true) {
        const message = viewerError(room, [owner, ...channels.keys()])
        if (message) return reply({ type: 'notice', message })
        id = 'watch:' + crypto.randomUUID()
      } else if (e.token) {
        id = Object.keys(keys).find((k) => k !== owner && keys[k] === e.token) || ''
        if (!id) return reply({ type: 'notice', message: 'Phiên đã hết hạn. Hãy vào lại phòng.' })
        channels.get(id)?.send({ type: 'left' })
      } else {
        let name: string
        try {
          name = checkName(e.name, room)
        } catch (err) {
          return reply({ type: 'notice', message: (err as Error).message })
        }
        id = crypto.randomUUID()
        keys[id] = crypto.randomUUID()
        room.players.push({ id, name })
      }
      listeners.delete(id)
      channels.set(id, c)
      if (!spectator(id)) reply({ type: 'ticket', code: room.code, token: keys[id] })
      broadcast()
    })
    const drop = () => {
      if (id && channels.get(id) === c) {
        listeners.delete(id)
        channels.delete(id)
        broadcast()
      }
    }
    c.on('close', drop)
    c.on('error', drop)
  }
  local({ type: 'ticket', code: room.code, token: keys[owner] })
  tick(room, Date.now())
  broadcast()
  return { accept, update, send: (a: Action) => action(owner, a, local) }
}

export function direct(entry: Entry, reply: Sink, interrupted: (s: string) => void): Link {
  let data: Saved | undefined
  if (!entry.code) {
    const code = Array.from({ length: 6 }, () => alphabet[pick(32)]).join('')
    const owner = crypto.randomUUID()
    const room = createRoom(code, entry)
    if (!room) throw Error('Cấu hình không hợp lệ.')
    room.players.push({ id: owner, name: checkName(entry.name) })
    data = { owner, room, keys: { [owner]: crypto.randomUUID() } }
  } else if (entry.token) {
    try {
      const saved: Saved = JSON.parse(localStorage.getItem(key(entry.code)) || 'null')
      if (saved?.keys[saved.owner] === entry.token && saved.room.code === entry.code) data = saved
    } catch {
      /* guest */
    }
  }
  const code = data?.room.code ?? entry.code!
  if (!/^[A-Z2-9]{6}$/.test(code)) throw Error('Mã phòng không hợp lệ.')
  const peer = data ? new Peer(roomId(code)) : new Peer()
  let host: ReturnType<typeof hostGame> | undefined
  let channel: DataConnection | undefined
  let stopped = false,
    retrying = false
  let retry: number | undefined, clock: number | undefined, deadline: number | undefined
  const timeout = () => {
    window.clearTimeout(deadline)
    deadline = window.setTimeout(
      () => fail('Không kết nối được phòng. Kiểm tra mã, mạng hoặc tab chủ phòng.'),
      16000,
    )
  }
  function stop() {
    stopped = true
    window.clearInterval(clock)
    window.clearTimeout(retry)
    window.clearTimeout(deadline)
    peer.destroy()
  }
  function fail(message: string) {
    if (stopped) return
    stop()
    interrupted(message)
  }
  function retryGuest() {
    if (stopped || retrying || data) return
    retrying = true
    window.clearTimeout(deadline)
    if (!entry.token && !entry.watch)
      return fail('Không tìm thấy chủ phòng. Kiểm tra mã mời và mạng.')
    interrupted('Đang kết nối lại với chủ phòng…')
    retry = window.setTimeout(connect, 2200)
  }
  function connect() {
    if (stopped) return
    retrying = false
    if (peer.disconnected) {
      peer.reconnect()
      timeout()
      return
    }
    timeout()
    const c = peer.connect(roomId(code), { reliable: true })
    channel = c
    c.on('open', () => c.send({ type: 'enter', entry }))
    c.on('data', (raw) => {
      if (stopped || c !== channel) return
      const r = raw as Reply
      if (r?.type === 'ticket') {
        if (r.code !== code || typeof r.token !== 'string') return
        entry.token = r.token
      }
      if (r?.type === 'state') {
        if (r.snapshot?.room?.code !== code) return
        window.clearTimeout(deadline)
      }
      if (r) reply(r)
    })
    c.on('close', () => {
      if (c === channel) retryGuest()
    })
    c.on('error', () => {
      if (c === channel) retryGuest()
    })
  }
  timeout()
  peer.on('open', () => {
    if (stopped) return
    if (data) {
      window.clearTimeout(deadline)
      if (!host) {
        host = hostGame(data, reply)
        clock = window.setInterval(() => host?.update(), 250)
      }
    } else if (!channel?.open) connect()
  })
  peer.on('connection', (c) => {
    if (host) host.accept(c)
    else c.close()
  })
  peer.on('disconnected', () => {
    if (!stopped && !peer.destroyed)
      retry = window.setTimeout(() => {
        if (!stopped && peer.disconnected) peer.reconnect()
      }, 2000)
  })
  peer.on('error', (e) => {
    if (stopped) return
    if (e.type === 'peer-unavailable') {
      retryGuest()
      return
    }
    if (e.type === 'unavailable-id')
      return fail('Phòng đã được mở ở tab khác. Hãy đóng tab đó rồi thử lại.')
    if (!host && !channel?.open)
      fail('Không kết nối được dịch vụ ghép phòng. Kiểm tra mạng rồi thử lại.')
  })
  return {
    stop,
    owner: !!data,
    send(a: Action) {
      if (host) host.send(a)
      else if (channel?.open) channel.send({ type: 'action', action: a })
    },
  }
}
