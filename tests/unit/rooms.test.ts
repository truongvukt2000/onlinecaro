import { afterAll, describe, expect, test, vi } from 'vitest'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { think } from '../../src/ai/quick'
import { advance, nextBot } from '../../src/game/bots'
import { empty, play, wins, type Level } from '../../src/game/engine'
import { addBot, dropPlayer, listing, present, startTournament } from '../../src/game/lobby'
import { act, seat, view, type Room } from '../../src/game/swiss'

function lobby(...names: string[]): Room {
  return {
    code: 'ABCDEF',
    players: names.map((name) => ({ id: name, name })),
    seconds: 30,
    rule: 'five',
    limit: 0,
    rounds: [],
    finished: false,
    open: true,
  }
}
let bots = 0
const add = (room: Room, level: Level) => addBot(room, level, 'bot' + bots++)

describe.each(['easy', 'medium', 'hard'] as const)('%s online', (level) => {
  test('wins, blocks and stays on the board', () => {
    for (const rule of ['five', 'free'] as const) {
      const { board, turn } = empty()
      const run = (steps = 100) => think({ board, turn, level, rule }, steps, () => 0.23)
      expect(run()).toBe(112)
      board.fill('O', 0, 4)
      expect(run()).toBe(4)
      board.fill('X', 30, 34)
      expect(run()).toBe(34)
      expect(run(0)).toBe(34)
    }
    // The last free cell of a board without a line.
    const { board, turn } = empty()
    for (let i = 0; i < 224; i++) board[i] = ((i % 15) + 2 * Math.floor(i / 15)) % 4 < 2 ? 'X' : 'O'
    expect(think({ board, turn, level, rule: 'free' }, 100)).toBe(224)
  })
})
test('two games against a bot differ', () => {
  const p = play(empty(), { side: 'X', i: 112 }, 'five')
  for (const level of ['medium', 'hard'] as const) {
    const replies = Array.from({ length: 40 }, () => think({ ...p, level, rule: 'five' }, 100))
    expect(new Set(replies).size).toBeGreaterThan(1)
  }
})
test('the hard bot sees a win by fours', () => {
  // Two closed threes that cross in cell 48: a four there threatens twice.
  let p = empty()
  const x = [45, 46, 47, 3, 18, 33],
    o = [200, 202, 204, 220, 222]
  x.forEach((i, n) => {
    p = play(p, { side: 'X', i }, 'five')
    if (n < 5) p = play(p, { side: 'O', i: o[n]! }, 'five')
  })
  p = play(p, { side: 'O', i: 224 }, 'five')
  expect(p.board.filter(Boolean)).toHaveLength(12)
  expect(p.turn).toBe('X')
  expect(think({ ...p, level: 'hard', rule: 'five' }, 100)).toBe(48)
  // The other side has to take one of the cells that the win needs. It may make fours of its
  // own first, as long as X can only answer them.
  p = { ...p, turn: 'O' }
  for (;;) {
    const i = think({ ...p, level: 'hard', rule: 'five' }, 100)
    if ([48, 49, 44, 63].includes(i)) break
    p = play(p, { side: 'O', i }, 'five')
    const answer = p.board.findIndex((s, j) => !s && wins(p.board, j, 'O', 'five').length)
    expect(answer).toBeGreaterThanOrEqual(0)
    p = play(p, { side: 'X', i: answer }, 'five')
  }
})
test('bots take seats with names of their own, and never the seat of the host', () => {
  const room = lobby('Minh', 'Máy dễ')
  for (const level of ['easy', 'easy', 'medium', 'hard'] as const)
    expect(add(room, level)).toBe(true)
  expect(room.players.slice(2).map((p) => p.name)).toEqual([
    'Máy dễ 2',
    'Máy dễ 3',
    'Máy vừa',
    'Máy khó',
  ])
  for (const junk of ['', 'toString', ['easy'], null, undefined, 0])
    expect(add(room, junk as Level)).toBe(false)
  expect(present(room, ['Minh'])).toHaveLength(5)
  expect(listing(room, 1)).toEqual({
    code: 'ABCDEF',
    host: 'Minh',
    rule: 'five',
    seconds: 30,
    people: 2,
    bots: 4,
    round: 0,
    limit: 0,
  })
  while (room.players.length < 16) expect(add(room, 'easy')).toBe(true)
  expect(add(room, 'easy')).toBe(false)
  expect(new Set(room.players.map((p) => p.name)).size).toBe(16)
  room.players.splice(1, 0, ...room.players.splice(4, 1))
  expect(dropPlayer(room, 'Minh')).toBe(true)
  expect(room.players[0]!.name).toBe('Máy dễ')
  expect(room.players[0]!.bot).toBeUndefined()
  expect(dropPlayer(room, 'Máy dễ')).toBe(false)
})
test('the list leaves out private, empty and finished rooms', () => {
  const room = lobby('Minh', 'Linh')
  expect(listing(room, 0)).toBeUndefined()
  expect(listing({ ...room, open: false }, 2)).toBeUndefined()
  expect(listing({ ...room, open: undefined }, 2)).toBeUndefined()
  expect(listing({ ...room, finished: true }, 2)).toBeUndefined()
  startTournament(room, 1, 2, 0, () => 0)
  // The draw has shuffled the seats, so nobody is shown as the host.
  expect(listing(room, 2)).toMatchObject({ round: 1, limit: 1, host: undefined })
})
test('a field of bots plays on by itself, and the clock still counts for a person', () => {
  const room = lobby('Minh')
  for (const level of ['easy', 'medium', 'hard', 'easy', 'hard', 'medium', 'easy'] as const)
    add(room, level)
  let now = 1000
  expect(nextBot(room)).toBe(Infinity)
  expect(startTournament(room, 2, present(room, ['Minh']).length, now, (n) => n - 1)).toBe(true)
  let calls = 0
  while (!room.finished) {
    const round = room.rounds.at(-1)!
    const mine = round.games.find((m) => seat(m, 'Minh'))
    // A round waits for Minh, who never answers: the toss and the game are lost on time.
    const at = Math.min(
      room.nextAt ?? Infinity,
      nextBot(room),
      ...round.games.map((m) => (m.result ? Infinity : m.deadline)),
    )
    expect(at).toBeGreaterThanOrEqual(now)
    expect(Number.isFinite(at)).toBe(true)
    if (nextBot(room) === at) expect(at % (!mine || mine.result ? 200 : 500)).toBe(0)
    now = at
    expect(advance(room, now)).toBe(true)
    calls++
  }
  const games = room.rounds.flatMap((r) => r.games)
  expect(games).toHaveLength(9)
  expect(room.rounds.at(-1)).toMatchObject({ final: true })
  for (const m of games) {
    const human = seat(m, 'Minh')
    if (human) expect(m).toMatchObject({ reason: 'time', result: human === 'X' ? 'O' : 'X' })
    else expect(m.reason).not.toBe('time')
  }
  // Multi-game series keep only the last board. Include the final and all intermissions.
  expect(calls).toBeLessThan(5000)
  for (const m of games)
    expect(Math.max(m.series!.wins.X, m.series!.wins.O)).toBe((m.series!.bestOf + 1) / 2)
})
test('a player receives the moves of the own table only', () => {
  const room = lobby('A', 'B', 'C', 'D')
  startTournament(room, 1, 4, 0, () => 0)
  for (const m of room.rounds[0]!.games) {
    delete m.toss
    expect(act(room, m.X, { type: 'move', round: 1, ply: 0, i: 112 }, 1)).toBe(true)
  }
  const { games } = view(room, 'A').rounds[0]!
  for (const m of games)
    if (seat(m, 'A')) expect(m.moves).toEqual([{ side: 'X', i: 112 }])
    else expect(m).toMatchObject({ moves: [], plies: 1 })
  expect(room.rounds[0]!.games.every((m) => m.moves.length === 1)).toBe(true)
})
describe('the Node server', () => {
  const folder = mkdtempSync(join(tmpdir(), 'caro-rooms-'))
  afterAll(() => {
    vi.unstubAllEnvs()
    rmSync(folder, { recursive: true, force: true })
  })
  test('deletes a saved room that nobody returns to', async () => {
    vi.stubEnv('EMPTY_SECONDS', '1')
    const file = join(folder, 'ABCDEF.json')
    writeFileSync(file, JSON.stringify({ room: lobby('Minh'), keys: { Minh: 'k' }, updated: 0 }))
    const { attach } = await import('../../server/rooms')
    const http = createServer((req, res) => rooms(req, res))
    const rooms = attach(http, folder)
    await new Promise<void>((done) => http.listen(0, '127.0.0.1', done))
    const { port } = http.address() as { port: number }
    const list = await fetch('http://127.0.0.1:' + port + '/rooms')
    expect(await list.json()).toEqual([])
    expect(existsSync(file)).toBe(true)
    await vi.waitFor(() => expect(existsSync(file)).toBe(false), { timeout: 4000 })
    http.close()
  })
})
