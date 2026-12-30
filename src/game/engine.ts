export type Side = 'X' | 'O'
export type Rule = 'five' | 'free'
export type Level = 'easy' | 'medium' | 'hard'
export const levels: Record<Level, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' }
// human is the side of the person against the bot, or of player 1 when two people share.
// toss lets rock, paper, scissors choose that side before each game.
export type Config = {
  mode: 'local' | 'bot'
  human: Side
  level: Level
  rule: Rule
  toss: boolean
}
export type Move = { i: number; side: Side }
export type Board = (Side | null)[]
export type Position = { board: Board; turn: Side; lines: number[][]; done: boolean }
export const other = (s: Side) => (s === 'X' ? 'O' : 'X')
export const empty = (): Position => ({
  board: Array(225).fill(null),
  turn: 'X',
  lines: [],
  done: false,
})
export const valid = (b: Board, i: number) =>
  Number.isInteger(i) && i >= 0 && i < 225 && b[i] === null
export const directions = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]
export function index(x: number, y: number) {
  return x >= 0 && x < 15 && y >= 0 && y < 15 ? y * 15 + x : -1
}

// The centre is hypothetical, so search can evaluate either side without mutating the board.
export function wins(b: Board, i: number, s: Side, rule: Rule) {
  const lines: number[][] = []
  for (const [x, y] of directions) {
    const line = [i]
    let blocked = 0
    for (const sign of [-1, 1]) {
      for (let n = sign; ; n += sign) {
        const j = index((i % 15) + n * x, Math.floor(i / 15) + n * y)
        if (b[j] !== s) {
          if (b[j] === other(s)) blocked++
          break
        }
        if (sign === 1) line.push(j)
        else line.unshift(j)
      }
    }
    if (rule === 'free' ? line.length >= 5 : line.length === 5 && blocked < 2) lines.push(line)
  }
  return lines
}
export function play(p: Position, m: Move, rule: Rule): Position {
  if (!m || p.done || m.side !== p.turn || !valid(p.board, m.i)) return p
  const board = p.board.slice()
  board[m.i] = m.side
  const lines = wins(board, m.i, m.side, rule)
  return { board, lines, turn: other(m.side), done: !!lines.length || !board.includes(null) }
}
export function replay(history: Move[], rule: Rule) {
  let p = empty()
  for (const m of history) {
    const next = play(p, m, rule)
    if (next === p) throw Error('Nước đi không hợp lệ')
    p = next
  }
  return p
}
export function undoIndex(h: Move[], c: Config) {
  return c.mode === 'local' ? h.length - 1 : h.findLastIndex((m) => m.side === c.human)
}
