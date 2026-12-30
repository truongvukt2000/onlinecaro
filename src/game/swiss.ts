import { other, play, replay, type Level, type Move, type Side, type Rule } from './engine.ts'
import { beats, hands, type Hand } from './toss.ts'

export type Player = { id: string; name: string; bot?: Level }
// Rock, paper, scissors before the first move. Attempts are numbered so that a late
// hand cannot count for the next one.
export type Toss = {
  n: number
  picks: Partial<Record<Side, Hand>>
  tied?: Hand
  ready?: boolean // snapshots only: the opponent has chosen
  until?: number // decided: the hands stay on show until then
}
export type Match = {
  X: string
  O: string
  moves: Move[]
  plies?: number // snapshots only: the number of moves at a table sent without them
  deadline: number
  toss?: Toss
  result?: Side | 'draw'
  reason?: 'line' | 'full' | 'time' | 'resign'
}
export type Round = { games: Match[]; bye?: string }
export type Room = {
  code: string
  rule: Rule
  seconds: number
  players: Player[]
  rounds: Round[]
  limit: number
  nextAt?: number
  finished: boolean
  open?: boolean // shown in the list of rooms
}
export type Snapshot = { room: Room; online: string[]; me: string; now: number }
export type Action =
  | { type: 'start'; limit: number }
  | { type: 'hand'; round: number; n: number; hand: Hand }
  | { type: 'move'; round: number; ply: number; i: number }
  | { type: 'resign'; round: number }
  | { type: 'leave' }
  | { type: 'remove'; id: string }
  | { type: 'bot'; level: Level }
export type Entry = {
  name: string
  code?: string
  token?: string
  rule: Rule
  seconds: number
  open?: boolean
}
export const capacity = 16
export const tossTime = 15000
export const revealTime = 3000
export const maxTosses = 5
export const maxRounds = (n: number) => (n < 2 ? 0 : n % 2 ? n : n - 1)
export const suggested = (n: number) =>
  Math.min(maxRounds(n), Math.ceil(Math.log2(Math.max(2, n))) + (n >= 8 ? 1 : 0))
export const current = (room: Room) => room.rounds.at(-1)
export const seat = (m: Match, id: string): Side | undefined =>
  m.X === id ? 'X' : m.O === id ? 'O' : undefined
export const tossing = (m: Match) => (m.toss && !m.toss.until && !m.result ? m.toss : undefined)

// What one player gets to see. An opponent's hand stays secret until both have chosen, and
// only the player's own table comes with its moves, which keeps the messages small.
export function view(room: Room, me: string): Room {
  const last = current(room)
  const rounds = room.rounds.map((round) => {
    const games = round.games.map((game) => {
      const side = seat(game, me)
      const m = side && round === last ? game : { ...game, moves: [], plies: game.moves.length }
      const t = tossing(m)
      if (!t) return m
      const mine = side && t.picks[side]
      const picks = mine ? { [side]: mine } : {}
      return { ...m, toss: { ...t, picks, ready: !!side && !!t.picks[other(side)] } }
    })
    return { ...round, games }
  })
  return { ...room, rounds }
}
export function table(room: Room) {
  const rows = room.players.map((p, seed) => ({
    ...p,
    seed,
    points: 0,
    bh: 0,
    w: 0,
    d: 0,
    l: 0,
    byes: 0,
    balance: 0,
    opponents: [] as string[],
  }))
  const byId = new Map(rows.map((r) => [r.id, r]))
  for (const round of room.rounds) {
    if (round.bye) {
      const row = byId.get(round.bye)!
      row.byes++
      row.points++
    }
    for (const m of round.games) {
      for (const side of ['X', 'O'] as const) {
        const r = byId.get(m[side])!
        r.balance += side === 'X' ? 1 : -1
        if (!m.result) continue
        r.opponents.push(m[other(side)])
        if (m.result === 'draw') {
          r.d++
          r.points += 0.5
        } else if (m.result === side) {
          r.w++
          r.points++
        } else r.l++
      }
    }
  }
  for (const r of rows) r.bh = r.opponents.reduce((n, id) => n + byId.get(id)!.points, 0)
  return rows.sort((a, b) => b.points - a.points || b.bh - a.bh || b.w - a.w || a.seed - b.seed)
}

// Find a minimum-cost perfect matching over at most 16 seats. Odd fields
// include a virtual bye. Costs are ordered by repeat, score gap, then colour.
export function pair(room: Room, now: number): Round {
  const rows = table(room)
  const n = rows.length + (rows.length % 2)
  const memo = new Map<number, { cost: number; j: number }>()
  function cost(i: number, j: number) {
    const a = rows[i],
      b = rows[j]
    if (!b) return a.byes * 1e10 + (rows.length - i) * 1e6
    const repeats = a.opponents.filter((id) => id === b.id).length
    return (
      repeats * 1e8 +
      Math.abs(a.points - b.points) * 1000 +
      Math.min(
        Math.abs(a.balance + 1) + Math.abs(b.balance - 1),
        Math.abs(a.balance - 1) + Math.abs(b.balance + 1),
      )
    )
  }
  const costs = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (j > i ? cost(i, j) : 0)),
  )
  function solve(mask: number): number {
    if (!mask) return 0
    const cached = memo.get(mask)
    if (cached) return cached.cost
    const i = 31 - Math.clz32(mask & -mask)
    let best = Infinity,
      partner = -1
    for (let j = i + 1; j < n; j++)
      if (mask & (1 << j)) {
        const value = costs[i][j] + solve(mask ^ (1 << i) ^ (1 << j))
        if (value < best) {
          best = value
          partner = j
        }
      }
    memo.set(mask, { cost: best, j: partner })
    return best
  }
  let mask = (1 << n) - 1
  solve(mask)
  const round: Round = { games: [] }
  while (mask) {
    const i = 31 - Math.clz32(mask & -mask),
      j = memo.get(mask)!.j
    mask ^= (1 << i) | (1 << j)
    const a = rows[i],
      b = rows[j]
    if (!b) {
      round.bye = a.id
      continue
    }
    const swap = a.balance > b.balance || (a.balance === b.balance && room.rounds.length % 2 === 1)
    round.games.push({
      X: swap ? b.id : a.id,
      O: swap ? a.id : b.id,
      moves: [],
      deadline: now + tossTime,
      toss: { n: 1, picks: {} },
    })
  }
  return round
}
// The winner takes X, which moves first. Someone who did not choose in time loses the
// toss. With no hands at all, or too many draws, the seats from the pairing stand.
function decide(room: Room, m: Match, t: Toss, now: number) {
  const { X, O } = t.picks
  if (X && X === O && t.n < maxTosses) {
    m.toss = { n: t.n + 1, picks: {}, tied: X }
    m.deadline = now + tossTime
    return
  }
  const swap = O && (!X || beats(O, X))
  if (swap) [m.X, m.O] = [m.O, m.X]
  const until = now + revealTime
  m.toss = { n: t.n, picks: swap ? { X: O, O: X } : t.picks, until }
  m.deadline = until + room.seconds * 1000
}
function settle(room: Room, now: number) {
  if (current(room)?.games.every((m) => m.result)) {
    if (room.rounds.length >= room.limit) room.finished = true
    else room.nextAt = now + 12000
  }
}
export function tick(room: Room, now: number) {
  const r = current(room)
  if (!r || room.finished) return false
  if (room.nextAt) {
    if (now < room.nextAt) return false
    delete room.nextAt
    room.rounds.push(pair(room, now))
    return true
  }
  let changed = false
  for (const m of r.games)
    if (!m.result && now >= m.deadline) {
      const t = tossing(m)
      if (t) decide(room, m, t, now)
      else {
        m.result = m.moves.length % 2 ? 'X' : 'O'
        m.reason = 'time'
      }
      changed = true
    }
  if (changed) settle(room, now)
  return changed
}
export function act(room: Room, id: string, a: Action, now: number) {
  if (
    !a ||
    (a.type !== 'move' && a.type !== 'resign' && a.type !== 'hand') ||
    room.finished ||
    a.round !== room.rounds.length
  )
    return false
  const m = current(room)?.games.find((g) => seat(g, id))
  if (!m || m.result || now >= m.deadline) return false
  const side = seat(m, id)!
  const t = tossing(m)
  if (a.type === 'hand') {
    if (!t || a.n !== t.n || t.picks[side] || !hands.includes(a.hand)) return false
    t.picks[side] = a.hand
    if (t.picks[other(side)]) decide(room, m, t, now)
    return true
  }
  if (a.type === 'resign') {
    m.result = other(side)
    m.reason = 'resign'
  } else {
    if (t || a.ply !== m.moves.length) return false
    const p = replay(m.moves, room.rule)
    const move: Move = { side, i: a.i }
    const next = play(p, move, room.rule)
    if (next === p) return false
    m.moves.push(move)
    m.deadline = now + room.seconds * 1000
    if (next.done) {
      m.result = next.lines.length ? side : 'draw'
      m.reason = next.lines.length ? 'line' : 'full'
    }
  }
  settle(room, now)
  return true
}
