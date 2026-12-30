import type { Move } from '../src/game/engine'
export function filled(win = false): Move[] {
  const ids = Array.from({ length: 225 }, (_, i) => i)
  const isX = (i: number) => ((i % 15) + 2 * Math.floor(i / 15)) % 4 < 2
  const xs = ids.filter(isX),
    os = ids.filter((i) => !isX(i))
  if (win) {
    // Extend the first row, leaving its middle gap until move 225.
    for (const [a, b] of [
      [2, 30],
      [3, 5],
    ]) {
      xs[xs.indexOf(b)] = a
      os[os.indexOf(a)] = b
    }
    xs.push(...xs.splice(xs.indexOf(2), 1))
  }
  return ids.map((i) => ({ side: i % 2 ? 'O' : 'X', i: (i % 2 ? os : xs)[i >> 1] }))
}
