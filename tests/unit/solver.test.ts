import { describe, expect, test } from 'vitest'
import { think } from '../../src/ai/quick'
import { choose, plans } from '../../src/ai/search'
import { solve } from '../../src/ai/solver'
import { empty, other, wins, type Level, type Rule, type Side } from '../../src/game/engine'

const cell = (row: number, column: number) => row * 15 + column
function setup(x: number[], o: number[]) {
  const { board } = empty()
  for (const i of x) board[i] = 'X'
  for (const i of o) board[i] = 'O'
  return board
}
function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
}
// Any move that wins for a side, read straight from the rules.
const winning = (board: ReturnType<typeof setup>, side: Side, rule: Rule) =>
  board.flatMap((s, i) => (!s && wins(board, i, side, rule).length ? [i] : []))

describe.each(['medium', 'hard'] as const)('%s', (level) => {
  const quick = (board: ReturnType<typeof setup>, turn: Side, rule: Rule = 'five') => {
    const start = performance.now()
    const late = () => performance.now() - start > 150
    return solve(board, turn, rule, { ...plans[level], late }, seeded(3))
  }
  test('answers a three with a gap', () => {
    const board = setup([cell(2, 2), cell(12, 3), cell(3, 11)], [108, 109, 111])
    for (const rule of ['five', 'free'] as const)
      for (const run of [quick, () => think({ board, turn: 'X', rule, level }, 60, seeded(1))])
        expect([107, 110, 112]).toContain(run(board, 'X', rule))
  })
  test('fills or stops a four with a gap', () => {
    const o = [106, 107, 109, 110]
    expect(quick(setup([20, 40, 60, 80], o), 'O')).toBe(108)
    expect(quick(setup([20, 40, 60, 80], o), 'X')).toBe(108)
  })
  test('knows that a five blocked at both ends does not win', () => {
    // X stands left of the four, so it can be stopped at its open end or one cell behind.
    const board = setup([105, 20, 40, 60], [106, 107, 108, 109])
    const i = quick(board, 'X')
    expect([110, 111]).toContain(i)
    board[i] = 'X'
    expect(winning(board, 'O', 'five')).toEqual([])
    // With both ends taken there is nothing to stop, and no reason to fill the gap.
    const shut = setup([105, 111, 20, 40], [106, 107, 108, 109])
    expect(winning(shut, 'O', 'five')).toEqual([])
    expect(winning(shut, 'O', 'free')).toEqual([110])
    expect(quick(shut, 'X', 'free')).toBe(110)
  })
  test('never misses a win or the only block', () => {
    const rng = seeded(11)
    for (let n = 0; n < 150; n++) {
      const rule = n % 2 ? 'free' : 'five'
      const { board } = empty()
      for (let k = 0, side: Side = 'X'; k < 10 + (n % 40); k++, side = other(side)) {
        const i = cell(3 + Math.floor(rng() * 8), 3 + Math.floor(rng() * 8))
        if (!board[i] && !wins(board, i, side, rule).length) board[i] = side
      }
      const own = winning(board, 'X', rule),
        foe = winning(board, 'O', rule)
      const i = think({ board, turn: 'X', rule, level }, 20, rng)
      expect(board[i]).toBeNull()
      if (own.length) expect(own).toContain(i)
      else if (foe.length === 1) {
        board[i] = 'X'
        expect(winning(board, 'O', rule)).toEqual([])
      }
    }
  })
})
test('hard finds a win by fours that is several moves long, offline too', () => {
  // Closed threes in a row and a column, crossing in cell 48.
  const board = setup([45, 46, 47, 3, 18, 33], [200, 202, 204, 220, 222, 224])
  const start = performance.now()
  expect(choose({ board, turn: 'X', level: 'hard', rule: 'five' }, () => 0.5)).toBe(48)
  // It does not use up its time once the win is found.
  expect(performance.now() - start).toBeLessThan(1000)
})
test('every level beats the one below it', () => {
  // The same openings from both sides. Seeds make the games repeatable.
  function score(a: Level, b: Level) {
    let won = 0
    for (let g = 0; g < 24; g++) {
      const rng = seeded(101 + (g >> 1)),
        rule = g % 4 < 2 ? 'five' : 'free'
      const { board } = empty()
      board[112] = 'X'
      for (const side of ['O', 'X'] as const) {
        const free = [96, 97, 98, 111, 113, 126, 127, 128].filter((i) => !board[i])
        board[free[Math.floor(rng() * free.length)]!] = side
      }
      let turn: Side = 'O'
      const first = g % 2 ? 'X' : 'O'
      for (let n = 3; n < 225; n++, turn = other(turn)) {
        const i = think({ board, turn, rule, level: turn === first ? a : b }, 60, rng)
        if (wins(board, i, turn, rule).length) {
          if (turn === first) won++
          break
        }
        board[i] = turn
      }
    }
    return won
  }
  expect(score('medium', 'easy')).toBeGreaterThanOrEqual(20)
  expect(score('hard', 'medium')).toBeGreaterThanOrEqual(17)
})
