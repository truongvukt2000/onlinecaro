import { test, expect } from 'vitest'
import {
  act,
  table,
  pair,
  tick,
  maxRounds,
  suggested,
  revealTime,
  type Room,
} from '../../src/game/swiss'
import { filled } from '../fixture'
// Let the seats from the pairing stand, so each test knows who has X.
function toss(room: Room, now: number) {
  const round = room.rounds.length
  for (const m of room.rounds.at(-1)!.games) {
    expect(act(room, m.X, { type: 'hand', round, n: 1, hand: 'rock' }, now)).toBe(true)
    expect(act(room, m.O, { type: 'hand', round, n: 1, hand: 'scissors' }, now)).toBe(true)
  }
  return now + revealTime
}
function setup(n: number): Room {
  const room: Room = {
    code: 'ABCDEF',
    players: Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'P' + i })),
    seconds: 30,
    rule: 'five',
    limit: suggested(n),
    rounds: [],
    finished: false,
  }
  room.rounds.push(pair(room, 100))
  return room
}
test.each([2, 3, 4, 5, 7, 8, 9, 15, 16])('complete Swiss field %i', (n) => {
  const room = setup(n)
  expect(room.limit).toBeLessThanOrEqual(maxRounds(n))
  let now = 110
  const byes = new Set()
  for (let i = 1; i <= room.limit; i++) {
    const round = room.rounds.at(-1)!
    expect(new Set(round.games.flatMap((m) => [m.X, m.O])).size).toBe(n - (n % 2))
    if (n % 2) {
      expect(round.bye).toBeDefined()
      expect(byes.has(round.bye)).toBe(false)
      byes.add(round.bye)
    }
    for (const m of round.games) {
      expect(act(room, m.O, { type: 'resign', round: i }, now)).toBe(true)
      expect(act(room, m.X, { type: 'resign', round: i }, now)).toBe(false)
    }
    expect(table(room).reduce((a, r) => a + r.points, 0)).toBe(i * Math.ceil(n / 2))
    if (i < room.limit) {
      expect(tick(room, now + 11999)).toBe(false)
      now += 12000
      expect(tick(room, now)).toBe(true)
    }
  }
  expect(room.finished).toBe(true)
  for (const row of table(room)) expect(new Set(row.opponents).size).toBe(row.opponents.length)
})
test('equal score first, timeouts, stale moves and Buchholz', () => {
  const room = setup(4)
  const [a, b] = room.rounds[0].games
  toss(room, 100 - revealTime)
  const move = { type: 'move', round: 1, ply: 0, i: 112 } as const
  expect(act(room, a.O, move, 200)).toBe(false)
  expect(act(room, a.X, move, 200)).toBe(true)
  expect(act(room, a.O, move, 200)).toBe(false)
  expect(act(room, a.O, { ...move, ply: 1 }, 200)).toBe(false)
  expect(tick(room, 30100)).toBe(true)
  expect(b.result).toBe('O')
  expect(tick(room, 30200)).toBe(true)
  expect(a.result).toBe('X')
  tick(room, 42200)
  const second = room.rounds[1].games
  toss(room, 42200 - revealTime)
  expect(second.some((m) => [m.X, m.O].includes(a.X) && [m.X, m.O].includes(b.O))).toBe(true)
  expect(act(room, second[0].X, move, 42201)).toBe(false)
  tick(room, 72200)
  const rows = table(room)
  for (const r of rows)
    expect(r.bh).toBe(
      rows.filter((o) => r.opponents.includes(o.id)).reduce((n, o) => n + o.points, 0),
    )
})
test('draw verified on server', () => {
  const room = setup(2),
    game = room.rounds[0].games[0]
  toss(room, 100)
  filled().forEach(({ i, side }, ply) =>
    expect(act(room, game[side], { type: 'move', round: 1, i, ply }, 200 + ply)).toBe(true),
  )
  expect(table(room).map((r) => r.points)).toEqual([0.5, 0.5])
  expect(room.finished).toBe(true)
})
