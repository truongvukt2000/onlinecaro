import { directions, index, other, wins, type Board, type Rule, type Side } from '../game/engine.ts'
import { choose, rank, type Task } from './search.ts'

// Bots for online rooms. The room server gives a move a few milliseconds, and its clock
// stands still while it computes, so these count steps instead of time.
const windows: number[][] = []
for (let i = 0; i < 225; i++)
  for (const [x, y] of directions) {
    const cells = [0, 1, 2, 3, 4].map((n) => index((i % 15) + n * x, Math.floor(i / 15) + n * y))
    if (!cells.includes(-1)) windows.push(cells)
  }
// Empty cells of each five in a row where one side has count stones and the other none.
function gaps(b: Board, side: Side, count: number) {
  const foe = other(side)
  return windows
    .filter((w) => !w.some((i) => b[i] === foe) && w.filter((i) => b[i]).length === count)
    .map((w) => w.filter((i) => !b[i]))
}
const winning = (b: Board, side: Side, rule: Rule) =>
  [...new Set(gaps(b, side, 4).flat())].filter((i) => wins(b, i, side, rule).length)

// The first move of a win by fours alone: each leaves one answer, until two threats stand
// at once. Nothing when there is none, or no steps are left to find it.
function force(b: Board, side: Side, rule: Rule, depth: number, steps: { left: number }) {
  const now = winning(b, side, rule)
  if (now.length) return now[0]
  const must = winning(b, other(side), rule)
  if (must.length > 1) return
  for (const i of new Set(gaps(b, side, 3).flat())) {
    if (must.length && i !== must[0]) continue
    if (steps.left-- <= 0) return
    b[i] = side
    const [answer, second] = winning(b, side, rule)
    let won = second !== undefined
    if (!won && answer !== undefined && depth && !wins(b, answer, other(side), rule).length) {
      b[answer] = other(side)
      won = force(b, side, rule, depth - 1, steps) !== undefined
      b[answer] = null
    }
    b[i] = null
    if (won) return i
  }
}
// easy picks among good moves, medium takes the best one, and hard also looks for forced
// wins, first its own and then those that a move would leave to the opponent. Nearly equal
// moves change places at random, or a game once won could be repeated move by move.
export function think(task: Task, steps: number, rng = Math.random) {
  if (task.level === 'easy') return choose(task, rng, () => 0)
  const { turn, rule } = task
  const b = task.board.slice()
  if (!b.some(Boolean)) return 112
  const moves = rank(b, turn, rule)
    .map(({ i, score }) => ({ i, score: score * (1 - rng() / 10) }))
    .sort((a, b) => b.score - a.score)
    .map((m) => m.i)
  if (task.level === 'hard' && moves.length > 1) {
    const win = force(b, turn, rule, 9, { left: steps / 2 })
    if (win !== undefined) return win
    const rest = { left: steps / 2 }
    for (const i of moves) {
      b[i] = turn
      const lost = force(b, other(turn), rule, 7, rest) !== undefined
      b[i] = null
      if (!lost) return i
    }
  }
  return moves[0] ?? b.indexOf(null)
}
