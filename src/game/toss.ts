export type Hand = 'scissors' | 'rock' | 'paper'
export const hands: Hand[] = ['scissors', 'rock', 'paper']
export const handNames: Record<Hand, string> = { scissors: 'Kéo', rock: 'Búa', paper: 'Bao' }
const prey: Record<Hand, Hand> = { scissors: 'paper', rock: 'scissors', paper: 'rock' }
export const beats = (a: Hand, b: Hand) => prey[a] === b
