import { test, expect, describe, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { choose, type Request } from '../../src/ai/search'
import { empty, valid, type Config } from '../../src/game/engine'
import { useGame } from '../../src/stores/game'
import { decode } from '../../src/persistence/save'

describe.each(['easy', 'medium', 'hard'] as const)('%s', (level) => {
  test.each(['five', 'free'] as const)('tactics %s', (rule) => {
    const { board, turn } = empty()
    const run = () => choose({ board, turn, level, rule }, () => 0.23)
    expect(run()).toBe(112)
    board.fill('O', 0, 4)
    expect(run()).toBe(4)
    board.fill('X', 30, 34)
    expect(run()).toBe(34)
    board[35] = 'X'
    expect(run()).toBe(rule === 'free' ? 34 : 4)
    board[35] = 'O'
    board[29] = null
    board.fill('X', 31, 35)
    board[30] = 'O'
    board[35] = null
    board[36] = 'O'
    expect(run()).toBe(rule === 'free' ? 35 : 4)
    board.fill('O', 60, 64)
    expect(valid(board, run())).toBe(true)
  })
  test('deadline', () => {
    const { board, turn } = empty()
    board[111] = 'O'
    let time = 0
    const i = choose(
      { board, turn, level, rule: 'five' },
      () => 0,
      () => (time += 10),
    )
    expect(valid(board, i)).toBe(true)
    expect(time).toBeLessThanOrEqual(1520)
  })
})
const bot: Config = { mode: 'bot', rule: 'five', level: 'hard', human: 'X', toss: false }
const jobs: { reply: (i: number) => void; error: () => void; stop: () => void }[] = []
let raw: string
beforeEach(() => {
  setActivePinia(createPinia())
  jobs.length = 0
  raw = ''
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('localStorage', {
    getItem: () => raw,
    setItem: (_: string, s: string) => (raw = s),
  })
  vi.stubGlobal(
    'Worker',
    class {
      onmessage!: (e: unknown) => void
      onerror!: (e: unknown) => void
      terminate = vi.fn()
      postMessage(job: Request) {
        const send = this.onmessage,
          fail = this.onerror
        jobs.push({
          reply: (i) => send({ data: { ...job, i } }),
          error: () => fail({ preventDefault() {} }),
          stop: this.terminate,
        })
      }
    },
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
test('undo opening, response, pending and stale replies', () => {
  const g = useGame()
  g.start({ ...bot, human: 'O' })
  g.put(10)
  g.undo()
  expect(g.history).toHaveLength(0)
  jobs[0].reply(112)
  g.undo()
  expect(g.back).toBe(-1)
  g.put(0)
  jobs[1].reply(1)
  g.undo()
  expect(g.history).toHaveLength(1)
  g.put(10)
  g.undo()
  expect(jobs[2].stop).toHaveBeenCalled()
  g.put(10)
  jobs[2].reply(2)
  expect(g.history).toHaveLength(2)
  g.restore()
  jobs[3].reply(3)
  expect(g.phase).toBe('thinking')
  g.start(bot)
  g.put(0)
  jobs[4].reply(5)
  expect(g.history).toHaveLength(1)
  g.menu()
  jobs[5].reply(10)
  g.resume()
  g.resume()
  expect(jobs).toHaveLength(7)
  jobs[6].reply(10)
  expect(g.history).toHaveLength(2)
})
test('watchdog and error', () => {
  const g = useGame()
  g.start(bot)
  g.put(112)
  vi.advanceTimersByTime(2001)
  expect(g.phase).toBe('playing')
  jobs[0].reply(1)
  g.put(1)
  jobs[1].error()
  expect(g.history).toHaveLength(4)
  expect(vi.getTimerCount()).toBe(0)
})
test('undo terminal and reject damaged saves', () => {
  const g = useGame()
  g.start({ ...bot, mode: 'local' })
  ;[0, 15, 1, 16, 2, 17, 3, 18, 4].forEach(g.put)
  expect(decode(raw).history).toEqual(g.history)
  const data = JSON.parse(raw)
  for (const history of [
    [{ i: 0, side: 'O' }],
    [{ i: 225, side: 'X' }],
    [
      { i: 0, side: 'X' },
      { i: 0, side: 'O' },
    ],
    [...g.history, { i: 25, side: 'O' }],
  ])
    expect(() => decode(JSON.stringify({ ...data, history }))).toThrow()
  expect(() => decode(JSON.stringify({ ...data, config: { ...bot, level: 'broken' } }))).toThrow()
  g.undo()
  expect(g.phase).toBe('playing')
  expect(g.history).toHaveLength(8)
})
test('repeatable weighted choice', () => {
  const { board, turn } = empty()
  board[112] = 'O'
  const solve = () => choose({ board, turn, level: 'easy', rule: 'five' }, () => 0.42)
  expect(solve()).toBe(solve())
  expect(valid(board, solve())).toBe(true)
})
