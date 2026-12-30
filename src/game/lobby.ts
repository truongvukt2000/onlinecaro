import { levels, type Level, type Rule } from './engine.ts'
import {
  capacity,
  current,
  finalRound,
  isFormat,
  maxRounds,
  pair,
  spectator,
  viewerLimit,
  type Entry,
  type Format,
  type Room,
} from './swiss.ts'
export const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function createRoom(code: string, entry: Entry): Room | undefined {
  const { rule, seconds, format = 'standard' } = entry
  if (!['five', 'free'].includes(rule) || ![30, 60, 90].includes(seconds) || !isFormat(format))
    return
  return {
    code,
    format,
    rule,
    seconds,
    players: [],
    rounds: [],
    limit: 0,
    finished: false,
    open: entry.open === true,
  }
}
export function checkName(value: unknown, room?: Room) {
  const name = typeof value === 'string' ? value.trim().normalize() : ''
  if (!name || name.length > 20 || /[\p{Cc}\p{Cf}]/u.test(name))
    throw Error('Tên cần từ 1 đến 20 ký tự.')
  if (room?.rounds.length) throw Error('Giải đã bắt đầu.')
  if (room && room.players.length >= capacity) throw Error('Phòng đã đủ 16 chỗ.')
  if (room?.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    throw Error('Tên này đã có trong phòng.')
  return name
}
// Everyone who can play now: the people connected, and the bots.
export const peopleOnly = (ids: Iterable<string>) => Array.from(ids).filter((id) => !spectator(id))
export const present = (room: Room, people: Iterable<string>) => [
  ...peopleOnly(people),
  ...room.players.filter((p) => p.bot).map((p) => p.id),
]
export function viewerError(room: Room | undefined, ids: Iterable<string>) {
  const all = Array.from(ids)
  if (!room || !peopleOnly(all).length) return 'Không tìm thấy phòng có người chơi.'
  if (all.filter(spectator).length >= viewerLimit) return 'Đã đủ 16 khán giả.'
}
export function hostId(room: Room, online: string[]) {
  if (!room.rounds.length) return room.players[0]?.id
  if (room.host && online.includes(room.host)) return room.host
  return room.players.find((p) => !p.bot && online.includes(p.id))?.id
}
// Keep invitations, connections, seats, bots and options. Returning to the lobby
// lets the host remove anyone who left before beginning the next tournament.
export function restartTournament(room: Room, id: string, online: string[], edition: number) {
  if (!room.finished || edition !== (room.edition ?? 0) || hostId(room, online) !== id) return false
  const i = room.players.findIndex((p) => p.id === id && !p.bot)
  if (i < 0) return false
  room.players.unshift(...room.players.splice(i, 1))
  room.rounds = []
  room.finished = false
  delete room.host
  delete room.nextAt
  return true
}
export function addBot(room: Room, level: Level, id: string) {
  if (room.players.length >= capacity || !Object.keys(levels).includes(level)) return false
  const base = 'Máy ' + levels[level].toLowerCase()
  const taken = new Set(room.players.map((p) => p.name.toLowerCase()))
  let name = base
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = base + ' ' + n
  room.players.push({ id, name, bot: level })
  return true
}
// Take a player out before the start. The first seat is the host's, so it goes to a person.
// False when only bots are left.
export function dropPlayer(room: Room, id: string) {
  room.players = room.players.filter((p) => p.id !== id)
  const i = room.players.findIndex((p) => !p.bot)
  if (i > 0) room.players.unshift(...room.players.splice(i, 1))
  return i >= 0
}
export const headcount = (people: number, bots: number) =>
  people + '\u00a0người' + (bots ? ', ' + bots + '\u00a0máy' : '')
// The public list only displays the host's name while the room is waiting.
export type Listing = {
  code: string
  format?: Format
  host?: string
  rule: Rule
  seconds: number
  people: number
  bots: number
  round: number
  limit: number
  final?: boolean
}
export function listing(room: Room, online: number): Listing | undefined {
  if (!room.open || !online || room.finished) return
  const { code, rule, seconds, players, limit } = room
  const bots = players.filter((p) => p.bot).length
  const round = room.rounds.length
  const host = round ? undefined : players[0]?.name
  return {
    code,
    host,
    format: room.format,
    rule,
    seconds,
    people: players.length - bots,
    bots,
    round,
    limit,
    final: current(room)?.final,
  }
}
export function startTournament(
  room: Room,
  limit: number,
  online: number,
  now: number,
  pick: (max: number) => number,
) {
  if (
    room.rounds.length ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > maxRounds(room.players.length) ||
    online !== room.players.length
  )
    return false
  room.limit = limit
  room.host = room.players[0]!.id
  room.edition = (room.edition ?? 0) + 1
  for (let i = room.players.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    ;[room.players[i], room.players[j]] = [room.players[j], room.players[i]]
  }
  room.rounds.push(room.players.length === 2 ? finalRound(room, now) : pair(room, now))
  return true
}
