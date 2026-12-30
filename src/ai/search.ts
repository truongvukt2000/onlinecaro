import {
  directions,
  index,
  other,
  wins,
  type Board,
  type Side,
  type Level,
  type Rule,
} from '../game/engine.ts'
export type Task = { board: Board; turn: Side; rule: Rule; level: Level }
export type Id = { gameId: number; revision: number; requestId: number }
export type Request = Task & Id
export type Reply = Id & { i: number }
const budget = { easy: 200, medium: 600, hard: 1500 }
const mate = 1e8
function shape(b: Board, i: number, s: Side) {
  let score = 0
  for (const [x, y] of directions) {
    let count = 1,
      open = 0
    for (const sign of [1, -1]) {
      for (let n = sign; ; n += sign) {
        const j = index((i % 15) + n * x, Math.floor(i / 15) + n * y)
        if (b[j] !== s) {
          if (b[j] === null) open++
          break
        }
        count++
      }
    }
    if (open && count < 5) score += [0, 1, 12, 160, 2500][count] * (open === 2 ? 5 : 1)
  }
  return score
}
// Sweep the whole board for immediate threats before pruning any moves. urgent hears of
// the first cell that has to be blocked, in case check stops the sweep.
export function rank(
  b: Board,
  side: Side,
  rule: Rule,
  check = () => {},
  urgent: (i: number) => void = () => {},
) {
  const moves: { i: number; score: number }[] = [],
    blocks: typeof moves = []
  for (let i = 0; i < 225; i++) {
    check()
    if (b[i]) continue
    if (wins(b, i, side, rule).length) return [{ i, score: mate }]
    const block = wins(b, i, other(side), rule).length
    if (block && !blocks.length) urgent(i)
    const attack = shape(b, i, side),
      defence = shape(b, i, other(side))
    const move = { i, score: attack + defence * 0.88 }
    if (block) blocks.push(move)
    else if (
      directions.some(([dx, dy]) =>
        [-1, 1].some((sign) => b[index((i % 15) + dx * sign, Math.floor(i / 15) + dy * sign)]),
      )
    )
      moves.push(move)
  }
  check()
  return (blocks.length ? blocks : moves).sort((a, b) => b.score - a.score).slice(0, 10)
}
export function choose(
  { board, turn, rule, level }: Task,
  rng = Math.random,
  now = () => performance.now(),
) {
  const b = board.slice()
  if (!b.some(Boolean)) return 112
  const deadline = now() + budget[level],
    timeout = Symbol()
  function check() {
    if (now() >= deadline) throw timeout
  }
  let best = b.indexOf(null)
  function search(side: Side, depth: number, alpha: number, beta: number, ply: number): number {
    check()
    const moves = rank(b, side, rule, check)
    if (!moves.length) return 0
    if (moves[0].score === mate) return mate - ply
    if (!depth) return moves[0].score
    let value = -Infinity
    for (const m of moves) {
      b[m.i] = side
      const v = -search(other(side), depth - 1, -beta, -alpha, ply + 1)
      b[m.i] = null
      value = Math.max(value, v)
      alpha = Math.max(alpha, v)
      if (alpha >= beta) break
    }
    return value
  }
  try {
    const moves = rank(b, turn, rule, check, (i) => (best = i))
    if (!moves.length) return best
    best = moves[0].i
    if (moves.length === 1) return best
    if (level === 'easy') {
      const pool = moves.slice(0, 5)
      let pick = rng() * pool.reduce((n, m) => n + m.score, 0)
      for (const m of pool) if ((pick -= m.score) <= 0) return m.i
      return best
    }
    for (let depth = 1; depth <= (level === 'medium' ? 2 : 8); depth++) {
      let high = -Infinity,
        candidate = best
      for (const m of moves) {
        check()
        b[m.i] = turn
        const score = -search(other(turn), depth - 1, -Infinity, -high, 1)
        b[m.i] = null
        if (score > high) {
          candidate = m.i
          high = score
        }
      }
      best = candidate
      if (Math.abs(high) > mate / 2) break
      moves.unshift(
        ...moves.splice(
          moves.findIndex((m) => m.i === best),
          1,
        ),
      )
    }
  } catch (e) {
    if (e !== timeout) throw e
  }
  return best
}
