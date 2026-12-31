import { describe, expect, test } from 'vitest'
import { createRoom, restartTournament, startTournament } from '../../src/game/lobby'
import { act, current, tick, turnKey, view, type Room } from '../../src/game/swiss'
import {
  handleChat,
  cleanText,
  historyLimit,
  messageLimit,
  voicePhrases,
  voiceCooldown,
  type VoiceId,
  channelFor,
  type ChatLog,
  type ChatPeer,
} from '../../src/game/chat'

function setup(n = 5) {
  const room = createRoom('ZXCVBN', { name: 'Minh', format: 'bo1', seconds: 60, rule: 'five' })!
  room.players = Array.from({ length: n }, (_, i) => ({ name: 'Đấu thủ ' + (i + 1), id: 'p' + i }))
  startTournament(room, 1, n, 1000, (k) => k - 1)
  const games = current(room)!.games
  const a = channelFor(room, 0),
    b = channelFor(room, 1)
  const logs = new Map<number, ChatLog>()
  const peers = new Map<string, ChatPeer>()
  function chat(id: string, channel: string, text?: string, now = 1100) {
    const peer = peers.get(id) ?? {}
    peers.set(id, peer)
    return handleChat(room, id, { type: 'chat', channel, text }, peer, logs, now)
  }
  return { room, a, b, games, logs, peers, chat }
}
const watch = 'watch:34ef98aa-13'
function concede(room: Room, table: number) {
  const m = current(room)!.games[table]
  expect(act(room, m.O, { type: 'resign', ...turnKey(room, m) }, 1200)).toBe(true)
}
describe('match chat', () => {
  test('only the six named recordings can trigger voice playback, never raw text or URLs', () => {
    const { room, a, b, games, chat, logs, peers } = setup()
    const { X, O } = games[0]
    const before = structuredClone(room)
    chat(X, a)
    const peer = peers.get(X)!
    const send = (voice: unknown, now = 1300, text?: string, channel = a) =>
      handleChat(room, X, { type: 'chat', channel, voice: voice as VoiceId, text }, peer, logs, now)
    for (const id of [
      '',
      'toString',
      'constructor',
      '__proto__',
      null,
      5,
      {},
      ['ga-vai'],
      'https://example.org/custom.mp3',
    ]) {
      expect(send(id).kind).toBe('error')
    }
    expect(send('ga-vai', 1200, 'caption').kind).toBe('error')
    expect(send('ga-vai', 1250, undefined, b).kind).toBe('error')
    expect(chat(O, a, undefined)).toMatchObject({ kind: 'history', lines: [] })
    expect(chat(O, a, 'Gà vãi!')).toMatchObject({ kind: 'line', line: { text: 'Gà vãi!' } })
    expect(logs.get(0)!.lines[0]).not.toHaveProperty('voice')
    expect(Object.values(voicePhrases)).toEqual([
      'Gà vãi!',
      'Nhanh cái tay lên!',
      'Lêu lêu',
      'Suy nghĩ lâu thế!',
      'Chết mày nè',
      'Thua đi cưng',
    ])
    let at = 1500
    for (const [id, text] of Object.entries(voicePhrases)) {
      expect(send(id, at)).toMatchObject({ kind: 'line', line: { text, voice: id, author: X } })
      at += voiceCooldown
    }
    expect(room).toEqual(before)
    expect(chat(watch, a)).toMatchObject({ kind: 'history', lines: logs.get(0)!.lines })
    expect(chat(watch, b)).toMatchObject({ kind: 'history', lines: [] })
  })
  test('voice cooldown follows the sender, survives a reconnect and leaves text available', () => {
    const { room, a, b, games, chat, logs, peers } = setup()
    const { X } = games[0]
    const send = (id: string, channel: string, now: number) =>
      handleChat(room, id, { type: 'chat', channel, voice: 'leu-leu' }, peers.get(id)!, logs, now)
    chat(watch, a)
    chat(X, a)
    expect(send(watch, a, 1200).kind).toBe('line')
    expect(send(X, a, 1200).kind).toBe('line')
    expect(chat(watch, a, '👏', 1300).kind).toBe('line')
    chat(watch, b)
    expect(send(watch, b, 4199).kind).toBe('error')
    expect(send(watch, b, 4200).kind).toBe('line')
    peers.delete(X)
    chat(X, a)
    expect(send(X, a, 4199).kind).toBe('error')
    expect(send(X, a, 4200).kind).toBe('line')
    expect(logs.get(1)!.lines).toHaveLength(1)
  })
  test('players are limited to their own match while bye, finished and spectator seats can follow one board at a time', () => {
    const { room, a, b, games, chat } = setup()
    const { X, O } = games[0]
    const bye = current(room)!.bye!
    const initial = structuredClone(room)
    expect(chat(X, a, 'without opening')).toMatchObject({ kind: 'error' })
    expect(chat(X, b)).toMatchObject({ kind: 'error' })
    expect(chat('absent', a)).toMatchObject({ kind: 'error' })
    expect(chat(watch, 'invalid')).toMatchObject({ kind: 'error' })
    expect(chat(X, a)).toMatchObject({ kind: 'history', lines: [] })
    expect(chat(X, a, ' Chào bạn! 👋 ')).toMatchObject({
      kind: 'line',
      line: { role: 'player', author: X, text: 'Chào bạn! 👋', seq: 1 },
    })
    expect(chat(O, a)).toMatchObject({ kind: 'history', lines: [{ text: 'Chào bạn! 👋' }] })
    expect(chat(games[1].X, b)).toMatchObject({ kind: 'history', lines: [] })
    expect(chat(watch, a)).toMatchObject({ kind: 'history', lines: [{ author: X }] })
    expect(chat(watch, a, '👏')).toMatchObject({
      kind: 'line',
      line: { name: 'Khán giả 34EF', role: 'viewer', seq: 2 },
    })
    expect(chat(watch, b)).toMatchObject({ kind: 'history', lines: [] })
    expect(chat(watch, a, 'sent to previous board')).toMatchObject({ kind: 'error' })
    expect(chat(bye, b)).toMatchObject({ kind: 'history' })
    expect(chat(bye, b, 'Cố lên!')).toMatchObject({
      kind: 'line',
      line: { author: bye, role: 'watching' },
    })
    expect(room).toEqual(initial)
    expect(JSON.stringify(view(room, watch))).not.toContain('Cố lên!')
    concede(room, 0)
    expect(chat(X, b)).toMatchObject({ kind: 'history', lines: [{ author: bye }] })
    expect(chat(X, b, 'Hay quá')).toMatchObject({ kind: 'line', line: { role: 'watching' } })
    expect(chat(games[1].X, a)).toMatchObject({ kind: 'error' })
  })
  test('no chat survives a round, lobby restart or new edition at the same table number', () => {
    const { a, chat, room } = setup(4)
    chat(watch, a)
    chat(watch, a, 'Good luck')
    concede(room, 0)
    concede(room, 1)
    tick(room, room.nextAt!)
    expect(chat(watch, a, 'late')).toMatchObject({ kind: 'error' })
    const final = channelFor(room, 0)
    expect(chat(watch, final)).toMatchObject({ kind: 'history', lines: [] })
    chat(watch, final, 'Chung kết!')
    concede(room, 0)
    expect(
      restartTournament(
        room,
        'p0',
        room.players.map((p) => p.id),
        1,
      ),
    ).toBe(true)
    expect(chat(watch, final)).toMatchObject({ kind: 'error' })
    expect(chat(watch, channelFor(room, 0))).toMatchObject({ kind: 'error' })
    startTournament(room, 1, 4, 20000, (k) => k - 1)
    expect(chat(watch, a)).toMatchObject({ kind: 'error' })
    expect(chat(watch, channelFor(room, 0))).toMatchObject({ kind: 'history', lines: [] })
  })
  test('server controls sender identity, history is bounded and per-socket rate limits also cover table changes', () => {
    const { room, a, b, chat, logs, peers } = setup()
    chat(watch, a)
    const forged = {
      type: 'chat',
      channel: a,
      author: 'p0',
      name: 'Host',
      role: 'X',
      at: 1,
      seq: 88,
      text: '🔥',
    } as const
    expect(handleChat(room, watch, forged, peers.get(watch)!, logs, 1100)).toMatchObject({
      kind: 'line',
      line: { author: watch, name: 'Khán giả 34EF', role: 'viewer', at: 1100, seq: 1, text: '🔥' },
    })
    for (let i = 2; i <= 4; i++) expect(chat(watch, a, '👏').kind).toBe('line')
    chat(watch, b)
    expect(chat(watch, b, 'flood', 6099).kind).toBe('error')
    expect(chat(watch, b, 'ok', 6100).kind).toBe('line')
    chat('p0', a)
    for (let i = 1; i <= historyLimit + 4; i++)
      expect(chat('p0', a, 'Nước ' + i, i * 5000).kind).toBe('line')
    const { lines } = logs.get(0)!
    expect(lines).toHaveLength(historyLimit)
    expect(lines[0]?.text).toBe('Nước 5')
    expect(lines.at(-1)?.seq).toBe(historyLimit + 8)
    expect(logs.get(1)?.lines).toHaveLength(1)
  })
  test('only plain visible content, preserving Vietnamese, ZWJ emoji and text at the length limit', () => {
    for (const bad of [
      null,
      undefined,
      [],
      123,
      {},
      ' \n\t',
      '\u200d\ufe0f',
      '\u200b',
      'x'.repeat(messageLimit + 1),
    ])
      expect(cleanText(bad)).toBe('')
    expect(cleanText('x'.repeat(messageLimit))).toHaveLength(messageLimit)
    expect(cleanText('  Ca\u0309m ơn! 👨‍👩‍👧‍👦 ❤️  ')).toBe('Cảm ơn! 👨‍👩‍👧‍👦 ❤️')
    expect(cleanText('A\u202eB')).toBe('A B')
    expect(cleanText('<b>Hẹn gặp lại</b>')).toBe('<b>Hẹn gặp lại</b>')
  })
})
