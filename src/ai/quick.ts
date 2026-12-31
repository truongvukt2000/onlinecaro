import { choose, plans, type Task } from './search.ts'
import { solve } from './solver.ts'

// Bots for online rooms. The room server gives a move a few milliseconds, and its clock
// stands still while it computes, so these count positions instead of time.
const perStep = 10
export function think(task: Task, steps: number, rng = Math.random) {
  const { board, turn, rule, level } = task
  if (level === 'easy') return choose(task, rng, () => 0)
  if (!board.some(Boolean)) return 112
  return solve(board, turn, rule, { ...plans[level], nodes: steps * perStep }, rng)
}
