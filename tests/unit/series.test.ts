import { expect, test } from 'vitest'
import { advance, nextBot } from '../../src/game/bots'
import {
  createRoom,
  hostId,
  listing,
  present,
  restartTournament,
  startTournament,
  viewerError,
} from '../../src/game/lobby'
import {
  act,
  beforeFinal,
  chooser,
  choiceTime,
  current,
  roundBreak,
  seat,
  standings,
  table,
  tick,
  turnKey,
  view,
  type Format,
  type Match,
  type Room,
} from '../../src/game/swiss'
import { filled } from '../fixture'

const now = 500
function setup(n = 2, limit = 1, format?: Format) {
  const room: Room = {
    code: 'ABCDEF',
    format,
    rule: 'five',
    seconds: 30,
    limit: 0,
    rounds: [],
    players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })),
    finished: false,
    open: true,
  }
  expect(startTournament(room, limit, n, now, (k) => k - 1)).toBe(true)
  return room
}
function concede(r: Room, m: Match, id: string, at = now) {
  expect(act(r, id, { type: 'resign', ...turnKey(r, m) }, at)).toBe(true)
}
function choose(r: Room, m: Match, id: string, side: 'X' | 'O', at = now) {
  expect(act(r, id, { type: 'choose', ...turnKey(r, m), side }, at)).toBe(true)
}
function decide(r: Room, m: Match, loser: string, at = now) {
  const count = (m.series!.bestOf + 1) / 2
  for (let n = 1; n <= count; n++) {
    concede(r, m, loser, at)
    if (n !== count) choose(r, m, loser, n === 1 ? 'X' : 'O', at)
  }
}
test('the lobby validates presets, only the host can change them and a rematch retains them', () => {
  const entry = { name: 'A', seconds: 60, rule: 'five' as const, open: true }
  expect(createRoom('ABCDEF', entry)?.format).toBe('standard')
  const room = createRoom('ABCDEF', { ...entry, format: 'bo1' })!
  room.players = ['A', 'B'].map((name) => ({ name, id: name }))
  const change = (id: string, format: Format, edition = 0) =>
    act(room, id, { type: 'format', format, edition }, now)
  for (const bad of [1, 3, 'BO3', 'bo5', 'constructor', '__proto__', null, ['bo3'], {}]) {
    expect(createRoom('ABCDEF', { ...entry, format: bad as Format })).toBeUndefined()
    expect(change('A', bad as Format)).toBe(false)
  }
  expect(change('B', 'bo3')).toBe(false)
  expect(change('watch:0', 'bo3')).toBe(false)
  expect(listing(room, 2)?.format).toBe('bo1')
  expect(change('A', 'bo3')).toBe(true)
  expect(view(room, 'watch:0').format).toBe('bo3')
  expect(startTournament(room, 1, 2, now, () => 1)).toBe(true)
  expect(change('A', 'bo1', 1)).toBe(false)
  const m = current(room)!.games[0]!
  expect(m.series?.bestOf).toBe(3)
  decide(room, m, 'B')
  expect(room.finished).toBe(true)
  expect(change('A', 'bo1', 1)).toBe(false)
  expect(restartTournament(room, 'A', ['A', 'B'], 1)).toBe(true)
  expect(room.format).toBe('bo3')
  expect(change('A', 'bo1')).toBe(false)
  expect(change('A', 'bo1', 1)).toBe(true)
  expect(startTournament(room, 1, 2, now, () => 1)).toBe(true)
  const rematch = current(room)!.games[0]!
  expect(rematch.series?.bestOf).toBe(1)
  concede(room, rematch, 'A')
  expect(room.finished).toBe(true)
  expect(standings(room)[0]!.id).toBe('B')
})
test.each([
  ['bo1', 1, 1],
  ['bo3', 3, 3],
  ['standard', 3, 5],
] as const)(
  '%s applies to each Swiss round, the title match and direct finals',
  (format, swiss, final) => {
    const duel = setup(2, 1, format)
    expect(current(duel)).toMatchObject({ final: true, games: [{ series: { bestOf: final } }] })
    const r = setup(5, 2, format)
    let t = now
    for (let i = 1; i <= 2; i++) {
      const round = current(r)!
      expect(round.bye).toBeTruthy()
      for (const m of round.games) {
        expect(m.series?.bestOf).toBe(swiss)
        expect(m.toss).toBeDefined()
        decide(r, m, m.O, t)
        expect(m.result).toBeTruthy()
        expect(m.series?.between).toBeUndefined()
        expect(m.series?.game).toBe(swiss === 1 ? 1 : 2)
      }
      expect(table(r).reduce((sum, p) => sum + p.points, 0)).toBe(3 * i)
      t += roundBreak
      expect(tick(r, t)).toBe(true)
    }
    const prior = table(r)
    const m = current(r)!.games[0]!
    expect(m).toMatchObject({ X: prior[0]!.id, O: prior[1]!.id, series: { bestOf: final } })
    decide(r, m, m.X, t)
    expect(r.finished).toBe(true)
    expect(standings(r)[0]!.id).toBe(prior[1]!.id)
    expect(table(r)).toEqual(prior)
  },
)
test('BO1 ends immediately on timeout and never offers a side choice', () => {
  const r = setup(2, 1, 'bo1')
  const m = current(r)!.games[0]!
  tick(r, m.deadline)
  tick(r, m.deadline)
  expect(m).toMatchObject({ result: 'O', reason: 'time', series: { wins: { X: 0, O: 1 } } })
  expect(m.series?.between).toBeUndefined()
  expect(r.finished).toBe(true)
})
test('two players go straight to BO5, with a single toss, side changes and a 3–2 finish', () => {
  const r = setup()
  const m = current(r)!.games[0]!
  const { X: a, O: b } = m
  expect(current(r)!.final).toBe(true)
  expect(listing(r, 2)?.final).toBe(true)
  expect(act(r, a, { type: 'hand', round: 1, n: 1, hand: 'rock' }, now)).toBe(true)
  expect(act(r, b, { type: 'hand', round: 1, n: 1, hand: 'paper' }, now)).toBe(true)
  expect(m.X).toBe(b)
  const old = turnKey(r, m)
  for (const [ply, i] of [0, 15, 1, 16, 2, 17, 3, 18, 4].entries())
    expect(act(r, ply % 2 ? a : b, { type: 'move', ...old, ply, i }, now + 3000)).toBe(true)
  expect(m.series).toMatchObject({
    bestOf: 5,
    game: 1,
    wins: { X: 1, O: 0 },
    between: { result: 'X', reason: 'line' },
  })
  expect(m.moves).toHaveLength(9)
  expect(chooser(m)).toBe(a)
  expect(act(r, b, { type: 'choose', ...old, side: 'X' }, now + 3100)).toBe(false)
  expect(act(r, a, { type: 'choose', ...old, side: 'bad' as 'X' }, now + 3100)).toBe(false)
  expect(act(r, a, { type: 'resign', ...old }, now + 3100)).toBe(false)
  expect(act(r, a, { type: 'move', ...old, ply: 9, i: 7 }, now + 3100)).toBe(false)
  choose(r, m, a, 'X', now + 3100)
  expect(m.moves).toEqual([])
  expect(m.toss).toBeUndefined()
  expect(m.X).toBe(a)
  expect(m.series!.wins).toEqual({ X: 0, O: 1 })
  expect(act(r, a, { type: 'move', ...old, ply: 0, i: 7 }, now + 3200)).toBe(false)
  expect(act(r, a, { type: 'hand', ...turnKey(r, m), n: 1, hand: 'paper' }, now + 3200)).toBe(false)
  concede(r, m, b, now + 3200)
  choose(r, m, b, 'O', now + 3300)
  expect(m.O).toBe(b)
  concede(r, m, a, now + 3400)
  choose(r, m, a, 'O', now + 3500)
  expect(m.O).toBe(a)
  concede(r, m, b, now + 3600)
  expect(r.finished).toBe(false)
  choose(r, m, b, 'X', now + 3700)
  expect(m.series).toMatchObject({ game: 5, wins: { X: 2, O: 2 } })
  concede(r, m, a, now + 3800)
  expect(r.finished).toBe(true)
  expect(standings(r)[0]!.id).toBe(b)
  expect(m.series!.wins).toEqual({ X: 3, O: 2 })
  expect(table(r).map((row) => row.points)).toEqual([0, 0])
})

test.each([3, 4, 5, 8, 15, 16])(
  'Swiss BO3 field of %i awards one point per series then a separate top-two final',
  (n) => {
    const r = setup(n, 2)
    let t = now
    for (let i = 1; i <= 2; i++) {
      const round = current(r)!
      expect(round.games).toHaveLength(Math.floor(n / 2))
      for (const m of round.games) {
        expect(m.series).toMatchObject({ bestOf: 3, game: 1 })
        expect(m.toss).toBeDefined()
        const loser = m.O
        const points = table(r).map((p) => p.points)
        concede(r, m, loser, t)
        expect(table(r).map((p) => p.points)).toEqual(points)
        expect(r.nextAt).toBeUndefined()
        choose(r, m, loser, 'X', t)
        concede(r, m, loser, t)
        expect(m.series!.wins).toEqual({ X: 0, O: 2 })
        expect(m.result).toBe('O')
      }
      expect(table(r).reduce((s, p) => s + p.points, 0)).toBe(i * Math.ceil(n / 2))
      expect(beforeFinal(r)).toBe(i === 2)
      expect(r.nextAt).toBe(t + roundBreak)
      t += roundBreak
      expect(tick(r, t - 1)).toBe(false)
      expect(tick(r, t)).toBe(true)
    }
    const swiss = table(r)
    const final = current(r)!
    expect(final.final).toBe(true)
    expect(final.games).toHaveLength(1)
    expect(final.games[0]).toMatchObject({
      X: swiss[0]!.id,
      O: swiss[1]!.id,
      series: { bestOf: 5 },
    })
    decide(r, final.games[0]!, swiss[0]!.id, t)
    expect(standings(r).map((p) => p.id)).toEqual([
      swiss[1]!.id,
      swiss[0]!.id,
      ...swiss.slice(2).map((p) => p.id),
    ])
    expect(table(r)).toEqual(swiss)
    expect(r.finished).toBe(true)
    expect(r.nextAt).toBeUndefined()
  },
)
test('a BO3 decider assigns a single match point even when sides change', () => {
  const r = setup(4)
  const m = current(r)!.games[0]!
  const { X: a, O: b } = m
  concede(r, m, b)
  choose(r, m, b, 'X')
  concede(r, m, a)
  expect(m.series?.wins).toEqual({ X: 1, O: 1 })
  expect(m.result).toBeUndefined()
  expect(table(r).every((p) => p.points === 0)).toBe(true)
  const restored = structuredClone(r)
  const next = current(restored)!.games[0]!
  choose(restored, next, a, 'O')
  expect(next.X).toBe(b)
  concede(restored, next, a)
  expect(next.series).toMatchObject({ wins: { X: 2, O: 1 }, game: 3 })
  expect(table(restored)[0]).toMatchObject({ id: b, points: 1, w: 1, opponents: [a] })
  expect(restored.nextAt).toBeUndefined()
})
test('timeout loses a game, offline choice defaults to X, no more tosses', () => {
  const r = setup(),
    m = current(r)!.games[0]!
  const loser = m.X
  tick(r, m.deadline)
  const t = m.deadline
  tick(r, t)
  expect(m.series?.between).toMatchObject({ reason: 'time', result: 'O' })
  expect(m.deadline).toBe(t + choiceTime)
  expect(tick(r, m.deadline - 1)).toBe(false)
  expect(act(r, loser, { type: 'choose', ...turnKey(r, m), side: 'O' }, m.deadline)).toBe(false)
  expect(tick(r, m.deadline)).toBe(true)
  expect(m.X).toBe(loser)
  expect(m.toss).toBeUndefined()
  expect(m.series?.game).toBe(2)
  expect(m.deadline).toBe(t + choiceTime + 30000)
})
test.each(['bo1', 'bo3', 'standard'] as const)(
  '%s draw does not give either player a win and reverses the opening order',
  (format) => {
    const r = setup(2, 1, format),
      m = current(r)!.games[0]!
    const { X: a, O: b } = m
    tick(r, m.deadline)
    const start = m.deadline - 30000
    filled().forEach(({ i, side }, ply) =>
      expect(act(r, m[side], { type: 'move', round: 1, i, ply }, start + ply)).toBe(true),
    )
    expect(m.series?.between?.result).toBe('draw')
    expect(chooser(m)).toBeUndefined()
    expect(tick(r, m.deadline)).toBe(true)
    expect(m).toMatchObject({ X: b, O: a, moves: [], series: { wins: { X: 0, O: 0 }, game: 2 } })
    expect(m.toss).toBeUndefined()
  },
)
test('only a connected host can restart, preserving players, options and invitations, rejecting stale commands', () => {
  const r = setup(),
    m = current(r)!.games[0]!
  const ids = r.players.map((p) => p.id)
  expect(restartTournament(r, m.X, ids, 1)).toBe(false)
  decide(r, m, m.O)
  expect(restartTournament(r, m.O, ids, 1)).toBe(false)
  expect(restartTournament(r, 'watch:a', [...ids, 'watch:a'], 1)).toBe(false)
  expect(restartTournament(r, m.X, ids, 0)).toBe(false)
  expect(restartTournament(r, m.X, ids, 1)).toBe(true)
  expect(r).toMatchObject({
    code: 'ABCDEF',
    rule: 'five',
    seconds: 30,
    limit: 1,
    open: true,
    finished: false,
    rounds: [],
  })
  expect(r.players.map((p) => p.id)).toEqual(ids)
  expect(startTournament(r, 1, 2, now, () => 0)).toBe(true)
  expect(r.host).toBe(ids[0])
  expect(r.players[0]!.id).toBe(ids[1])
  expect(act(r, ids[0]!, { type: 'resign', round: 1, edition: 1, game: 1 }, now)).toBe(false)
  const second = current(r)!.games[0]!
  decide(r, second, second.X)
  expect(hostId(r, [ids[1]!])).toBe(ids[1])
  expect(restartTournament(r, ids[1]!, [ids[1]!], 2)).toBe(true)
  expect(r.players[0]!.id).toBe(ids[1])
})
test('viewers never take seats, learn unrevealed hands or act, idle players may watch every board', () => {
  const r = setup(5),
    round = current(r)!,
    observer = 'watch:1'
  const ids = r.players.map((p) => p.id)
  expect(viewerError(r, [observer])).toBeTruthy()
  expect(viewerError(r, [...ids, observer])).toBeUndefined()
  expect(viewerError(r, [...ids, ...Array.from({ length: 16 }, (_, i) => 'watch:' + i)])).toContain(
    'đủ',
  )
  expect(present(r, [...ids, observer])).toEqual(ids)
  for (const m of round.games) {
    act(r, m.X, { type: 'hand', round: 1, n: 1, hand: 'paper' }, now)
    const hidden = current(view(r, observer))!.games.find((g) => seat(g, m.X))
    expect(hidden?.toss?.picks).toEqual({})
    act(r, m.O, { type: 'hand', round: 1, n: 1, hand: 'rock' }, now)
    expect(act(r, observer, { type: 'move', round: 1, i: 0, ply: 0 }, now + 3000)).toBe(false)
    expect(act(r, m.X, { type: 'move', round: 1, i: 0, ply: 0 }, now + 3000)).toBe(true)
  }
  for (const id of [observer, round.bye!])
    for (const m of current(view(r, id))!.games) expect(m.moves).toHaveLength(1)
  const playing = round.games[0]!.X
  const seen = current(view(r, playing))!.games
  for (const m of seen) expect(m.moves).toHaveLength(seat(m, playing) ? 1 : 0)
  decide(r, round.games[0]!, playing, now + 3500)
  expect(current(view(r, playing))!.games[1]!.moves).toHaveLength(1)
})
test('a bot that loses picks X without repeating the toss', () => {
  const r = setup(),
    m = current(r)!.games[0]!
  r.players[1]!.bot = 'medium'
  const bot = m.O
  concede(r, m, bot)
  const t = nextBot(r)
  expect(t).toBeLessThan(m.deadline)
  expect(advance(r, t)).toBe(true)
  expect(m.X).toBe(bot)
  expect(m.toss).toBeUndefined()
  advance(r, nextBot(r))
  expect(m.moves).toEqual([{ i: 112, side: 'X' }])
})
