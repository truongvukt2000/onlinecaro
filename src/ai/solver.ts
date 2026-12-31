import type { Board, Rule, Side } from '../game/engine.ts'

// The stronger bots. Every empty cell knows, for both sides and in all four directions, what
// a stone there would make. A move only changes the cells within five steps of it, so these
// kinds are kept up to date instead of being worked out again for each position.
//
// open: the opponent has no single answer to a four, or it turns into such a four next.
const two = 2,
  open3 = 5,
  four = 6,
  open4 = 7,
  five = 8
// The kind of a stone that can grow into another kind with one more stone, by that kind:
// nothing, one, two, open two, three, open three. Fours are told apart in judge.
const grows = [0, 1, 1, 1, 2, 3, 4, 5]
const reach = 5
const wide = 15 + 2 * reach
const size = wide * wide
const steps = [1, wide, wide + 1, wide - 1]
const mate = 1e6
const at = (i: number) => (Math.floor(i / 15) + reach) * wide + (i % 15) + reach
const back = (p: number) => (Math.floor(p / wide) - reach) * 15 + (p % wide) - reach
const inside = Array.from({ length: 225 }, (_, i) => at(i))

// The five cells on either side of a stone, two bits each: free, own, foe or edge. Kinds are
// stored plus one, and worked out when a line is first met.
class Lines {
  known = new Uint8Array(1 << 20)
  private line = new Uint8Array(2 * reach + 1)
  // An empty board, to start every position from.
  keys = new Int32Array(8 * size)
  kinds = new Uint8Array(8 * size)
  private rule: Rule
  constructor(rule: Rule) {
    this.rule = rule
    const cells = new Uint8Array(size).fill(3)
    for (const p of inside) cells[p] = 0
    for (let d = 0; d < 4; d++)
      for (const p of inside) {
        let key = 0
        for (let k = -reach, slot = 0; k <= reach; k++)
          if (k) key |= (cells[p + k * steps[d]] ?? 3) << (2 * slot++)
        for (const s of [0, 4]) {
          this.keys[(s + d) * size + p] = key
          this.kinds[(s + d) * size + p] = this.kind(key)
        }
      }
  }
  kind(key: number) {
    if (this.known[key]) return this.known[key] - 1
    const { line } = this
    for (let j = 0; j < 10; j++) line[j < reach ? j : j + 1] = (key >> (2 * j)) & 3
    line[reach] = 1
    // Nothing behind an edge or a foe matters, which leaves far fewer lines to judge.
    for (const sign of [-1, 1])
      for (let k = 1, shut = false; k <= reach; k++) {
        const j = reach + sign * k
        if (shut) line[j] = 3
        else if (line[j] > 1) {
          shut = true
          if (this.rule === 'free') line[j] = 3
        }
      }
    const kind = this.judge()
    this.known[key] = kind + 1
    return kind
  }
  private won() {
    const { line } = this
    let a = reach,
      b = reach
    while (a > 0 && line[a - 1] === 1) a--
    while (b < 10 && line[b + 1] === 1) b++
    const n = b - a + 1
    return this.rule === 'free' ? n >= 5 : n === 5 && !(line[a - 1] === 2 && line[b + 1] === 2)
  }
  private canWin() {
    const { line } = this
    for (let j = 0; j <= 10; j++) {
      if (line[j]) continue
      line[j] = 1
      const won = this.won()
      line[j] = 0
      if (won) return true
    }
    return false
  }
  private judge(): number {
    const { line, known } = this
    let key = 0,
      room = 0,
      own = 0,
      foes = 0
    for (let j = 0, slot = 0; j <= 10; j++) {
      if (line[j] < 2) room++
      if (line[j] === 1) own++
      if (line[j] === 2) foes++
      if (j !== reach) key |= line[j] << (2 * slot++)
    }
    if (known[key]) return known[key] - 1
    let kind = 0
    if (this.won()) kind = five
    else if (room < 5 || (room === 5 && foes === 2)) kind = 0
    else if (own === 1) kind = 1
    else {
      let best = 0
      for (let j = 0; j <= 10 && best < five; j++) {
        if (line[j]) continue
        line[j] = 1
        best = Math.max(best, this.judge())
        line[j] = 0
      }
      if (best === five) {
        kind = open4
        for (let j = 0; j <= 10 && kind === open4; j++) {
          if (line[j]) continue
          line[j] = 2
          if (!this.canWin()) kind = four
          line[j] = 0
        }
      } else kind = grows[best]
    }
    known[key] = kind + 1
    return kind
  }
}
const lines: Partial<Record<Rule, Lines>> = {}

// Zobrist keys from a fixed seed, two for each side and cell.
const zobrist = new Int32Array(4 * size)
for (let n = 0, x = 0x2545f491; n < zobrist.length; n++) {
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  zobrist[n] = x
}

export type Limits = {
  // Moves to look ahead, and how many of them to consider at each step.
  depth: number
  width: number
  // How many fours in a row to follow at the end of a line, and at its start.
  fours: number
  rush: number
  // Positions to visit, and a clock that is asked now and then.
  nodes: number
  late?: () => boolean
  // Moves this close to each other change places at random.
  noise: number
}
const none = 0,
  exact = 1,
  lower = 2,
  upper = 3
// What a kind is worth to the side to move and to the side that waits, by direction and cell.
const mine = [0, 0, 1, 3, 5, 12, 24, 0, 0]
const theirs = [0, 0, 1, 2, 4, 9, 18, 80, 0]
// The same for trying moves in a good order.
const attack = [0, 1, 4, 14, 16, 70, 80, 3000, 90000]
const defend = [0, 1, 3, 10, 11, 45, 50, 1200, 40000]
const stopped = Symbol()

export function solve(board: Board, turn: Side, rule: Rule, limits: Limits, rng = Math.random) {
  const shapes = (lines[rule] ??= new Lines(rule))
  const { known } = shapes
  const cells = new Uint8Array(size).fill(3)
  for (const p of inside) cells[p] = 0
  const keys = shapes.keys.slice(),
    kinds = shapes.kinds.slice()
  // Empty cells by side and kind, once for each direction.
  const count = new Int32Array(18)
  for (let l = 0; l < 8; l++) for (const p of inside) count[(l >> 2) * 9 + kinds[l * size + p]]++
  let hash = 0,
    check = 0,
    left = 0,
    nodes = 0
  const seed = Math.floor(rng() * 2 ** 32) | 0
  // Positions met before. A long search gets the room for more of them.
  const room = limits.nodes < 1e5 ? 1 << 12 : 1 << 18
  const checks = new Int32Array(room),
    values = new Int32Array(room),
    abouts = new Int32Array(room)

  function toggle(p: number, side: number, on: 1 | -1) {
    hash ^= zobrist[side * size + p]
    check ^= zobrist[(side + 2) * size + p]
    left -= on
    for (let l = 0; l < 8; l++) count[(l >> 2) * 9 + kinds[l * size + p]] -= on
    cells[p] = on === 1 ? side + 1 : 0
    for (let d = 0; d < 4; d++)
      for (let sign = -1; sign < 2; sign += 2) {
        const step = steps[d] * sign
        for (let k = 1, q = p + step; k <= reach && cells[q] !== 3; k++, q += step) {
          // Seen from q the stone lies the other way.
          const shift = 2 * (sign === 1 ? reach - k : reach + k - 1)
          for (let s = 0; s < 2; s++) {
            const l = (s * 4 + d) * size + q
            const key = (keys[l] += on * ((s === side ? 1 : 2) << shift))
            if (cells[q]) continue
            const was = kinds[l],
              now = known[key] ? known[key] - 1 : shapes.kind(key)
            if (was === now) continue
            count[s * 9 + was]--
            count[s * 9 + now]++
            kinds[l] = now
          }
        }
      }
  }
  const put = (p: number, side: number) => toggle(p, side, 1)
  const take = (p: number, side: number) => toggle(p, side, -1)
  const best = (p: number, side: number) => {
    const l = side * 4 * size + p
    return Math.max(kinds[l], kinds[l + size], kinds[l + 2 * size], kinds[l + 3 * size])
  }
  const find = (side: number, kind: number) =>
    inside.find((p) => !cells[p] && best(p, side) === kind)!
  // Cells that may stop the fives of a side: the fifth cell, or with blocked ends the cell
  // behind it. Those that do not are found out by the next move. The last stone of that side
  // tells where to look, when it is known.
  function answers(side: number, last = 0) {
    const list: number[] = []
    let rest = count[side * 9 + five]
    const look = (p: number, d: number) => {
      if (cells[p] || kinds[(side * 4 + d) * size + p] !== five) return
      rest--
      if (!list.includes(p)) list.push(p)
      if (rule === 'free') return
      let a = p - steps[d],
        b = p + steps[d]
      while (cells[a] === side + 1) a -= steps[d]
      while (cells[b] === side + 1) b += steps[d]
      if (cells[a] === 2 - side && !cells[b] && !list.includes(b)) list.push(b)
      if (cells[b] === 2 - side && !cells[a] && !list.includes(a)) list.push(a)
    }
    if (last)
      for (let d = 0; d < 4; d++)
        for (let k = 1 - reach; k < reach; k++) {
          const p = last + k * steps[d]
          if (cells[p] === 0) look(p, d)
        }
    else for (let n = 0; rest && n < 225; n++) for (let d = 0; d < 4; d++) look(inside[n], d)
    return list
  }
  function visit() {
    if (++nodes > limits.nodes || (nodes % 64 === 0 && limits.late?.())) throw stopped
  }
  // A win by fours alone: each leaves the other side nothing but to answer it. Returns the
  // first move, or 0 when none is found.
  let spare = 0
  function force(side: number, depth: number): number {
    const foe = 1 - side
    if (count[side * 9 + five]) return find(side, five)
    const must = count[foe * 9 + five]
    if (!must && count[side * 9 + open4]) return find(side, open4)
    if (!depth || !(count[side * 9 + four] + count[side * 9 + open4])) return 0
    for (const p of inside) {
      if (cells[p] || best(p, side) < four) continue
      if (spare-- <= 0) return 0
      visit()
      put(p, side)
      let won = !count[foe * 9 + five]
      if (won)
        for (const q of answers(side, p)) {
          put(q, foe)
          won = force(side, depth - 1) > 0
          take(q, foe)
          if (!won) break
        }
      take(p, side)
      if (won) return p
    }
    return 0
  }

  const list = Array.from({ length: 64 }, () => new Int32Array(225))
  const rate = new Float64Array(size)
  // The moves worth a look, the most promising first.
  function moves(side: number, ply: number, first: number, width: number) {
    const out = list[ply],
      foe = 1 - side
    let n = 0
    if (count[foe * 9 + five]) {
      for (const p of answers(foe)) out[n++] = p
      return n
    }
    const pressed = count[foe * 9 + open4] > 0
    for (const p of inside) {
      if (cells[p]) continue
      let score = 0,
        top = 0,
        ours = 0,
        others = 0
      for (let d = 0; d < 4; d++) {
        const a = kinds[(side * 4 + d) * size + p],
          b = kinds[(foe * 4 + d) * size + p]
        score += attack[a] + defend[b]
        if (a >= open3) ours += a === open3 ? 2 : 3
        if (b >= open3) others += b === open3 ? 2 : 3
        if (a > top) top = a
        if (b > top) top = b
      }
      if (top < (pressed ? four : two)) continue
      // Two threats at once.
      if (ours > 3) score += ours > 4 ? 1500 : 500
      if (others > 3) score += others > 4 ? 700 : 300
      if (p === first) score = Infinity
      rate[p] = score
      let j = Math.min(n, width)
      if (j === width && score <= rate[out[width - 1]]) continue
      if (j === width) j--
      else n++
      for (; j > 0 && rate[out[j - 1]] < score; j--) out[j] = out[j - 1]
      out[j] = p
    }
    return n
  }
  function judge(side: number) {
    const a = side * 9,
      b = 9 - a
    let value = 0
    for (let k = two; k <= open4; k++) value += count[a + k] * mine[k] - count[b + k] * theirs[k]
    if (limits.noise)
      value += ((Math.imul(hash ^ seed, 0x9e3779b1) >>> 16) / 65536 - 0.5) * limits.noise
    return Math.round(value)
  }
  let chosen = 0
  function search(side: number, depth: number, alpha: number, beta: number, ply: number): number {
    visit()
    const foe = 1 - side
    if (count[side * 9 + five]) {
      if (!ply) chosen = find(side, five)
      return mate - ply - 1
    }
    const must = count[foe * 9 + five]
    if (!left) return 0
    if (!must && count[side * 9 + open4]) {
      if (!ply) chosen = find(side, open4)
      return mate - ply - 3
    }
    if (ply > 60) return judge(side)
    const slot = hash & (room - 1)
    let first = 0
    if (checks[slot] === check && ply) {
      const about = abouts[slot],
        flag = about & 3
      if (flag !== none) first = about >> 12
      if (flag !== none && ((about >> 2) & 1023) >= depth + 64) {
        let v = values[slot]
        if (v > mate / 2) v -= ply
        else if (v < -mate / 2) v += ply
        if (flag === exact || (flag === lower && v >= beta) || (flag === upper && v <= alpha))
          return v
      }
    }
    if (depth <= 0 && !must) {
      if (limits.fours) {
        spare = 40
        if (force(side, limits.fours)) return mate - ply - 5
      }
      return judge(side)
    }
    if (ply === 1 && limits.rush) {
      spare = Math.min(limits.nodes / 20, 300)
      if (force(side, limits.rush)) return mate - ply - 5
    }
    const n = moves(side, ply, ply ? first : chosen, ply ? limits.width : limits.width + 6)
    if (!n) {
      if (!ply) chosen = inside.find((p) => !cells[p])!
      return judge(side)
    }
    const start = alpha
    let value = -Infinity,
      top = list[ply][0]
    for (let m = 0; m < n; m++) {
      const p = list[ply][m]
      put(p, side)
      let v: number
      if (!m) v = -search(foe, depth - 1, -beta, -alpha, ply + 1)
      else {
        // Later moves get a shorter look first, unless they are answers or make a four.
        const calm = depth > 2 && !must && !count[side * 9 + five]
        const less = !calm || m < 3 ? 0 : m > 7 && depth > 3 ? 2 : 1
        v = -search(foe, depth - 1 - less, -alpha - 1, -alpha, ply + 1)
        if (v > alpha && less) v = -search(foe, depth - 1, -alpha - 1, -alpha, ply + 1)
        if (v > alpha && v < beta) v = -search(foe, depth - 1, -beta, -alpha, ply + 1)
      }
      take(p, side)
      if (v > value) {
        value = v
        top = p
        // The best move so far stands when the time runs out in the middle of a round.
        if (!ply && (v > alpha || !m)) chosen = p
      }
      if (v > alpha) alpha = v
      if (alpha >= beta) break
    }
    checks[slot] = check
    values[slot] = value > mate / 2 ? value + ply : value < -mate / 2 ? value - ply : value
    abouts[slot] =
      (top << 12) | ((depth + 64) << 2) | (value >= beta ? lower : value <= start ? upper : exact)
    return value
  }

  left = 225
  board.forEach((s, i) => s && put(at(i), s === 'X' ? 0 : 1))
  const side = turn === 'X' ? 0 : 1
  try {
    // A quick look gives an answer to fall back on.
    const n = moves(side, 0, 0, 1)
    chosen = n ? list[0][0] : inside.find((p) => !cells[p])!
    if (count[side * 9 + five]) return back(find(side, five))
    if (limits.rush) {
      spare = Math.min(limits.nodes / 4, 20000)
      const win = force(side, limits.rush)
      if (win) return back(win)
    }
    for (let depth = 1; depth <= limits.depth; depth++) {
      const value = search(side, depth, -Infinity, Infinity, 0)
      if (Math.abs(value) > mate / 2) break
      // Only one move can hold.
      if (count[(1 - side) * 9 + five] && moves(side, 0, chosen, 2) === 1) break
    }
  } catch (e) {
    if (e !== stopped) throw e
  }
  return back(chosen)
}
