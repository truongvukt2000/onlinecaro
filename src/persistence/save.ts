import { replay, type Config, type Move } from '../game/engine'
export const key = 'caro3d'
export type Save = { version: 1; config: Config; history: Move[] }
export function decode(raw: string): Save {
  const data = JSON.parse(raw)
  const c = data?.config
  if (c && c.toss === undefined) {
    // Saved before the toss existed, when player 1 always had X.
    c.toss = true
    if (c.mode === 'local') c.human = 'X'
  }
  if (
    data?.version !== 1 ||
    !c ||
    !['bot', 'local'].includes(c.mode) ||
    !['five', 'free'].includes(c.rule) ||
    !['X', 'O'].includes(c.human) ||
    !['easy', 'medium', 'hard'].includes(c.level) ||
    typeof c.toss !== 'boolean' ||
    !Array.isArray(data.history) ||
    data.history.length > 225
  )
    throw Error('Bản lưu không hợp lệ')
  replay(data.history, c.rule)
  return data
}
