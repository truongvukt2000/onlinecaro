import { current, seat, spectator, tossing, type Room } from './swiss.ts'
import type { Side } from './engine.ts'

export const messageLimit = 200
export const historyLimit = 40
export type ChatLine = {
  seq: number
  at: number
  author: string
  name: string
  role: Side | 'player' | 'watching' | 'viewer'
  text: string
}
// A subscription follows a match through side swaps, draws and all games in the series.
export const channelFor = (room: Room, table: number) =>
  [room.code, room.edition ?? 0, room.rounds.length, table].join('/')
export type ChatAction = { type: 'chat'; channel: string; text?: string }
export type ChatEvent = { channel: string } & (
  | { kind: 'history'; lines: ChatLine[] }
  | { kind: 'line'; line: ChatLine }
  | { kind: 'error'; message: string }
)
export type ChatPeer = { channel?: string; recent?: number[] }
export type ChatLog = { channel: string; lines: ChatLine[] }
export type ChatStorage = {
  get(table: number): ChatLog | undefined
  set(table: number, log: ChatLog): void
}

export function cleanText(value: unknown) {
  if (typeof value !== 'string' || value.length > messageLimit) return ''
  // Keep ZWJ emoji sequences. Strip direction overrides and control characters.
  const text = value
    .normalize()
    .replace(/[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/gu, ' ')
    .trim()
  return text.length <= messageLimit && /[^\s\p{Cf}\p{M}]/u.test(text) ? text : ''
}

// State is per connection. Never forward an asserted name, role, timestamp or identifier.
// Omitting text subscribes to a table and reads its recent messages.
export function handleChat(
  room: Room,
  id: string,
  action: ChatAction,
  peer: ChatPeer,
  logs: ChatStorage,
  now: number,
): ChatEvent {
  const channel =
    typeof action.channel === 'string' && action.channel.length <= 40 ? action.channel : ''
  const reject = (message: string): ChatEvent => ({ channel, kind: 'error', message })
  const games = current(room)?.games ?? []
  const table = games.findIndex((_, i) => channelFor(room, i) === channel)
  const match = games[table]
  const viewer = spectator(id)
  const player = room.players.find((p) => p.id === id && !p.bot)
  const playing = games.find((m) => !m.result && seat(m, id))
  if (!match || (!viewer && !player) || (playing && playing !== match))
    return reject('Bạn không thể chat ở bàn này.')

  const read = () => {
    const log = logs.get(table)
    return log?.channel === channel ? log.lines : []
  }
  if (action.text === undefined) {
    peer.channel = channel
    return { kind: 'history', channel, lines: read() }
  }
  if (channel !== peer.channel) return reject('Hãy mở lại bàn để chat.')
  const text = cleanText(action.text)
  if (!text) return reject('Nhập tin nhắn từ 1 đến ' + messageLimit + ' ký tự.')
  const recent = (peer.recent ?? []).filter((t) => now - t < 5000)
  if (recent.length >= 4) return reject('Bạn gửi hơi nhanh. Chờ vài giây rồi thử lại nhé.')
  peer.recent = [...recent, now]
  const lines = read()
  const side = seat(match, id)
  const line: ChatLine = {
    seq: (lines.at(-1)?.seq ?? 0) + 1,
    at: now,
    author: id,
    name: player?.name ?? 'Khán giả ' + id.slice(6, 10).toUpperCase(),
    role: viewer ? 'viewer' : !side ? 'watching' : tossing(match) ? 'player' : side,
    text,
  }
  logs.set(table, { channel, lines: [...lines, line].slice(-historyLimit) })
  return { kind: 'line', channel, line }
}
