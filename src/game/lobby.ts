import { capacity, maxRounds, pair, type Room } from './swiss.ts'
export const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function checkName(value: unknown, room?: Room) {
  const name = typeof value === 'string' ? value.trim().normalize() : ''
  if (!name || name.length > 20 || /[\p{Cc}\p{Cf}]/u.test(name))
    throw Error('Tên cần từ 1 đến 20 ký tự.')
  if (room?.rounds.length) throw Error('Giải đã bắt đầu.')
  if (room && room.players.length >= capacity) throw Error('Phòng đã đủ 16 người.')
  if (room?.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    throw Error('Tên này đã có trong phòng.')
  return name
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
  for (let i = room.players.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    ;[room.players[i], room.players[j]] = [room.players[j], room.players[i]]
  }
  room.rounds.push(pair(room, now))
  return true
}
