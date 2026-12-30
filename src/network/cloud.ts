import type { Action, Entry } from '../game/swiss'
import type { Link, Packet, Reply, Sink } from './protocol'

const beat = 20000
const patience = 10000

// Rooms live on the server, so either player can drop and come back with the ticket.
export function cloud(
  url: string,
  data: Entry,
  reply: Sink,
  interrupted: (s: string) => void,
): Link {
  const base = url.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws'
  let entry = { ...data }
  let ws: WebSocket | undefined
  let stopped = false,
    tries = 0
  let retry: number | undefined, silence: number | undefined
  const post = (p: Packet) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(p))

  function listen() {
    window.clearTimeout(silence)
    silence = window.setTimeout(drop, patience)
  }
  function drop() {
    const old = ws
    ws = undefined
    old?.close()
    window.clearTimeout(silence)
    window.clearTimeout(retry)
    if (stopped) return
    tries++
    if (!entry.token && tries > 4) {
      stop()
      interrupted('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      return
    }
    interrupted(
      entry.token ? 'Mất kết nối. Đang vào lại phòng…' : 'Chưa kết nối được máy chủ. Đang thử lại…',
    )
    const delay = Math.min(1000 * 2 ** (tries - 1), 15000)
    retry = window.setTimeout(connect, delay * (0.75 + Math.random() / 2))
  }
  function connect() {
    window.clearTimeout(retry)
    retry = undefined
    const c = new WebSocket(base + (entry.code ? '/' + entry.code : ''))
    ws = c
    listen()
    c.onopen = () => {
      if (c === ws) post({ type: 'enter', entry })
    }
    c.onmessage = (e) => {
      if (c !== ws) return
      window.clearTimeout(silence)
      if (e.data === 'pong') return
      const r = JSON.parse(e.data) as Reply
      if (r.type === 'ticket') entry = { ...entry, code: r.code, token: r.token }
      if (r.type === 'state') tries = 0
      reply(r)
    }
    c.onclose = () => {
      if (c === ws) drop()
    }
  }
  function ping() {
    if (ws?.readyState !== WebSocket.OPEN) return
    ws.send('ping')
    listen()
  }
  // Phones suspend sockets, so check as soon as the page or the network returns.
  function wake() {
    if (document.visibilityState === 'hidden') return
    if (retry !== undefined) connect()
    else ping()
  }
  const pulse = window.setInterval(ping, beat)
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  function stop() {
    stopped = true
    window.clearInterval(pulse)
    window.clearTimeout(retry)
    window.clearTimeout(silence)
    window.removeEventListener('online', wake)
    document.removeEventListener('visibilitychange', wake)
    const old = ws
    ws = undefined
    old?.close()
  }
  connect()
  return { stop, owner: false, send: (action: Action) => void post({ type: 'action', action }) }
}
