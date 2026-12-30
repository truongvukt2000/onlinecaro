import { test, expect, describe } from 'vitest'
import { empty, wins, replay, play } from '../../src/game/engine'
import { filled } from '../fixture'
describe.each(['five', 'free'] as const)('%s', (rule) => {
  test.each([1, 15, 14, 16])('direction %i', (d) => {
    const { board: b } = empty()
    for (let n = -2; n <= 2; n++) b[112 + d * n] = 'X'
    const ok = () => wins(b, 112, 'X', rule).length > 0
    expect(ok()).toBe(true)
    b[112 - d * 3] = 'O'
    expect(ok()).toBe(true)
    b[112 + d * 3] = 'O'
    expect(ok()).toBe(rule === 'free')
    b[112 + d * 3] = 'X'
    expect(ok()).toBe(rule === 'free')
    b[112 + d] = 'O'
    expect(ok()).toBe(false)
  })
  test('corner and crossing', () => {
    const { board: b } = empty()
    b.fill('X', 0, 5)
    b[5] = 'O'
    expect(wins(b, 0, 'X', rule)).toEqual([[0, 1, 2, 3, 4]])
    b[5] = 'X'
    for (let i = 15; i <= 60; i += 15) b[i] = 'X'
    expect(wins(b, 0, 'X', rule)).toHaveLength(rule === 'free' ? 2 : 1)
  })
  test.each([true, false])('last move win %s', (win) => {
    const p = replay(filled(win), rule)
    expect(p.done).toBe(true)
    expect(!!p.lines.length).toBe(win)
    expect(play(p, { i: 0, side: p.turn }, rule)).toBe(p)
  })
  test('illegal moves', () => {
    const p = play(empty(), { i: 0, side: 'X' }, rule)
    for (const i of [-1, 0, 1.2, 225]) expect(play(p, { i, side: 'O' }, rule)).toBe(p)
    expect(play(p, { i: 1, side: 'X' }, rule)).toBe(p)
  })
})
