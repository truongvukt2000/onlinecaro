import { test, expect } from 'vitest'
import {
  act,
  maxTosses,
  pair,
  revealTime,
  seat,
  tick,
  tossTime,
  view,
  type Room,
} from '../../src/game/swiss'
import { beats, hands, type Hand } from '../../src/game/toss'
import { decode } from '../../src/persistence/save'

function setup(n = 2) {
  const room: Room = {
    code: 'ABCDEF',
    players: Array.from({ length: n }, (_, i) => ({ id: 'id' + i, name: 'P' + i })),
    seconds: 30,
    rule: 'five',
    limit: 1,
    rounds: [],
    finished: false,
  }
  room.rounds.push(pair(room, 0))
  const game = room.rounds[0]!.games[0]!
  const { X: a, O: b } = game
  const show = (id: string, hand: unknown, n = game.toss!.n, now = 100) =>
    act(room, id, { type: 'hand', round: 1, n, hand: hand as Hand }, now)
  return { room, game, a, b, show }
}
test('every hand beats exactly one other', () => {
  for (const h of hands) {
    expect(beats(h, h)).toBe(false)
    expect(hands.filter((o) => beats(h, o))).toHaveLength(1)
  }
  expect(beats('scissors', 'paper')).toBe(true)
  expect(beats('paper', 'rock')).toBe(true)
  expect(beats('rock', 'scissors')).toBe(true)
})
test.each(hands.flatMap((x) => hands.map((y) => [x, y] as const)))(
  'the winner of %s against %s has X',
  (x, y) => {
    const { room, game, a, b, show } = setup()
    expect(show(b, y)).toBe(true)
    expect(show(a, x)).toBe(true)
    if (x === y) {
      expect(game.toss).toEqual({ n: 2, picks: {}, tied: x })
      expect(game.deadline).toBe(100 + tossTime)
      return
    }
    const [first, second] = beats(x, y) ? [a, b] : [b, a]
    expect([game.X, game.O]).toEqual([first, second])
    expect(game.toss!.picks).toEqual(beats(x, y) ? { X: x, O: y } : { X: y, O: x })
    expect(game.deadline).toBe(100 + revealTime + 30000)
    const move = { type: 'move', round: 1, ply: 0, i: 112 } as const
    expect(act(room, second, move, 200)).toBe(false)
    expect(act(room, first, move, 200)).toBe(true)
  },
)
test('no moves, changed minds, late or forged hands', () => {
  const { room, game, a, b, show } = setup()
  for (const id of [a, b])
    expect(act(room, id, { type: 'move', round: 1, ply: 0, i: 112 }, 50)).toBe(false)
  for (const junk of ['lizard', ['rock'], 'toString', null, undefined, 0])
    expect(show(a, junk)).toBe(false)
  expect(show('stranger', 'rock')).toBe(false)
  expect(show(a, 'rock')).toBe(true)
  expect(show(a, 'paper')).toBe(false)
  expect(show(b, 'rock')).toBe(true)
  // A hand sent for the first attempt must not count for the second.
  expect(show(b, 'paper', 1)).toBe(false)
  expect(game.toss!.picks).toEqual({})
  expect(show(b, 'paper', 2, 100 + tossTime)).toBe(false)
  expect(show(b, 'paper', 2)).toBe(true)
  expect(show(a, 'rock', 2)).toBe(true)
  expect(game.X).toBe(b)
  expect(show(a, 'rock', 2)).toBe(false)
})
test('a hand stays secret until both have chosen', () => {
  const { room, game, a, b, show } = setup(4)
  const other = room.rounds[0]!.games[1]!.X
  show(a, 'paper')
  const seen = (id: string) => view(room, id).rounds[0]!.games[0]!
  expect(seen(a).toss).toMatchObject({ picks: { X: 'paper' }, ready: false })
  expect(seen(b).toss).toMatchObject({ picks: {}, ready: true })
  for (const id of [b, other]) expect(JSON.stringify(view(room, id))).not.toContain('paper')
  expect(game.toss!.picks).toEqual({ X: 'paper' })
  show(b, 'scissors')
  for (const id of [a, b, other])
    expect(seen(id).toss!.picks).toEqual({ X: 'scissors', O: 'paper' })
})
test('the clock settles an unfinished toss, then starts the game', () => {
  for (const chosen of ['a', 'b', '']) {
    const { room, game, a, b, show } = setup()
    if (chosen) show(chosen === 'a' ? a : b, 'rock')
    expect(tick(room, tossTime - 1)).toBe(false)
    expect(tick(room, tossTime)).toBe(true)
    expect(seat(game, chosen === 'b' ? b : a)).toBe('X')
    expect(game.result).toBeUndefined()
    const end = tossTime + revealTime + 30000
    expect(tick(room, end - 1)).toBe(false)
    expect(tick(room, end)).toBe(true)
    expect(game).toMatchObject({ result: 'O', reason: 'time' })
  }
})
test('endless draws keep the drawn seats', () => {
  const { game, a, b, show } = setup()
  for (let n = 1; n <= maxTosses; n++) {
    expect(game.toss!.until).toBeUndefined()
    for (const id of [a, b]) expect(show(id, 'rock', n)).toBe(true)
  }
  expect(game.toss!.until).toBeDefined()
  expect([game.X, game.O]).toEqual([a, b])
})
test('resigning during the toss, and rooms saved before it existed', () => {
  const { room, game, a, b } = setup()
  expect(act(room, b, { type: 'resign', round: 1 }, 50)).toBe(true)
  expect(game.result).toBe('X')
  const old = setup()
  delete old.game.toss
  expect(view(old.room, a)).toEqual(old.room)
  expect(act(old.room, a, { type: 'move', round: 1, ply: 0, i: 112 }, 50)).toBe(true)
})
test('games saved before the toss keep player 1 on X', () => {
  const save = (config: object) =>
    decode(JSON.stringify({ version: 1, history: [{ i: 112, side: 'X' }], config })).config
  const old = { mode: 'local', rule: 'five', human: 'O', level: 'easy' }
  expect(save(old)).toMatchObject({ human: 'X', toss: true })
  expect(save({ ...old, mode: 'bot' })).toMatchObject({ human: 'O', toss: true })
  expect(save({ ...old, toss: false })).toMatchObject({ human: 'O', toss: false })
  expect(() => save({ ...old, toss: 'yes' })).toThrow()
})
