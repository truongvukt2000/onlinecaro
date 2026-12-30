import { think } from '../ai/quick.ts'
import { replay } from './engine.ts'
import { act, current, tick, tossing, tossTime, type Match, type Room } from './swiss.ts'
import { hands } from './toss.ts'

// Bots answer on a common beat, so that one wake-up of a room serves all of its tables.
// A person gets time to see their own move first. Two bots play faster, and hurry once
// everybody is waiting for them.
const beat = 500
const hurry = 200
type Turn = { m: Match; id: string; at: number }

function turns(room: Room) {
  const list: Turn[] = []
  if (room.finished || room.nextAt) return list
  const bots = new Set(room.players.filter((p) => p.bot).map((p) => p.id))
  const games = (current(room)?.games ?? []).filter((m) => !m.result)
  const alone = (m: Match) => bots.has(m.X) && bots.has(m.O)
  const pace = games.every(alone) ? hurry : beat
  for (const m of games) {
    const t = tossing(m)
    const sides = t
      ? (['X', 'O'] as const).filter((s) => !t.picks[s])
      : [m.moves.length % 2 ? ('O' as const) : ('X' as const)]
    const since = m.deadline - (t ? tossTime : room.seconds * 1000)
    const at = (Math.floor(since / pace) + (alone(m) ? 1 : 2)) * pace
    for (const s of sides) if (bots.has(m[s])) list.push({ m, id: m[s], at })
  }
  return list
}
// When the next bot has something to do.
export const nextBot = (room: Room) => Math.min(...turns(room).map((t) => t.at))

// Run the clocks, then every bot whose time has come. They share the steps, which keeps
// the work of one call the same for one table and for eight.
export function advance(room: Room, now: number, steps = 60, rng = Math.random) {
  let changed = tick(room, now)
  const due = turns(room).filter((t) => t.at <= now)
  for (const { m, id } of due) {
    const round = room.rounds.length
    const t = tossing(m)
    if (t) {
      const hand = hands[Math.floor(rng() * hands.length)]!
      changed = act(room, id, { type: 'hand', round, n: t.n, hand }, now) || changed
    } else {
      const { board, turn } = replay(m.moves, room.rule)
      const level = room.players.find((p) => p.id === id)!.bot!
      const i = think({ board, turn, rule: room.rule, level }, steps / due.length, rng)
      changed = act(room, id, { type: 'move', round, ply: m.moves.length, i }, now) || changed
    }
  }
  return changed
}
