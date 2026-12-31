import type { Action, Entry, Snapshot } from '../game/swiss.ts'
import type { ChatEvent } from '../game/chat.ts'

// Messages shared by the browser-hosted rooms and the Cloudflare rooms.
export type Packet = { type: 'enter'; entry: Entry } | { type: 'action'; action: Action }
export type Reply =
  | { type: 'chat'; event: ChatEvent }
  | { type: 'state'; snapshot: Snapshot }
  | { type: 'ticket'; code: string; token: string }
  | { type: 'notice'; message: string }
  | { type: 'left' }
export type Sink = (r: Reply) => void
export type Link = { stop(): void; owner: boolean; send(a: Action): void }
