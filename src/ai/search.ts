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
import { solve } from './solver.ts'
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
// How the two stronger levels think. Medium answers every direct threat, but it looks only two
// moves ahead and misjudges quiet positions. Hard searches as deep as it is given time for.
export const plans = {
  medium: { depth: 2, width: 8, fours: 0, rush: 1, nodes: Infinity, noise: 160 },
  hard: { depth: 30, width: 14, fours: 5, rush: 14, nodes: Infinity, noise: 3 },
}
export function choose(
  { board, turn, rule, level }: Task,
  rng = Math.random,
  now = () => performance.now(),
) {
  if (!board.some(Boolean)) return 112
  const deadline = now() + budget[level],
    timeout = Symbol()
  if (level !== 'easy')
    return solve(board, turn, rule, { ...plans[level], late: () => now() >= deadline }, rng)
  let best = board.indexOf(null)
  try {
    const check = () => {
      if (now() >= deadline) throw timeout
    }
    const moves = rank(board, turn, rule, check, (i) => (best = i))
    if (!moves.length) return best
    best = moves[0].i
    if (moves.length === 1) return best
    const pool = moves.slice(0, 5)
    let pick = rng() * pool.reduce((n, m) => n + m.score, 0)
    for (const m of pool) if ((pick -= m.score) <= 0) return m.i
  } catch (e) {
    if (e !== timeout) throw e
  }
  return best
}
