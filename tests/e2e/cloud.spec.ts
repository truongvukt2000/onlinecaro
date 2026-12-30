import { test, expect, type WebSocketRoute } from '@playwright/test'
import type { Action, Entry, Snapshot } from '../../src/game/swiss'
import type { Hand } from '../../src/game/toss'
import type { Packet, Reply } from '../../src/network/protocol'

// Protocol checks against the Cloudflare rooms, run by TEST_CLOUD=1.
test.skip(process.env.TEST_CLOUD !== '1', 'needs the Cloudflare worker')
const base = process.env.ROOMS_URL || 'ws://127.0.0.1:8787'
const site = process.env.ROOMS_ORIGIN || 'http://127.0.0.1:4184'
const entry: Entry = { name: 'Minh', rule: 'five', seconds: 30 }

function dial(path: string, origin = site) {
  const Socket = WebSocket as unknown as new (url: string, init: object) => WebSocket
  const ws = new Socket(base + path, { headers: { origin } })
  const seen: Reply[] = []
  let wake = () => {}
  const opened = new Promise<boolean>((done) => {
    ws.onopen = () => done(true)
    ws.onerror = () => done(false)
  })
  ws.onmessage = (e) => {
    if (e.data === 'pong') return
    seen.push(JSON.parse(e.data))
    wake()
  }
  async function next<T extends Reply['type']>(
    type: T,
    ok: (r: Extract<Reply, { type: T }>) => boolean = () => true,
    ms = 8000,
  ) {
    const end = Date.now() + ms
    for (;;) {
      const i = seen.findIndex((r) => r.type === type && ok(r as Extract<Reply, { type: T }>))
      if (i >= 0) return seen.splice(0, i + 1).at(-1) as Extract<Reply, { type: T }>
      const left = end - Date.now()
      if (left <= 0) throw Error('No ' + type + ' within ' + ms + ' ms')
      await new Promise<void>((done) => {
        const t = setTimeout(done, left)
        wake = () => (clearTimeout(t), done())
      })
    }
  }
  const post = (p: Packet) => ws.send(JSON.stringify(p))
  return {
    ws,
    opened,
    seen,
    next,
    enter: (e: Entry) => post({ type: 'enter', entry: e }),
    act: (action: Action) => post({ type: 'action', action }),
    state: (ok: (s: Snapshot) => boolean, ms?: number) =>
      next('state', (r) => ok(r.snapshot), ms).then((r) => r.snapshot),
  }
}
async function sit(code: string, e: Entry) {
  const c = dial('/ws' + (code && '/' + code))
  expect(await c.opened).toBe(true)
  c.enter(e)
  return { ...c, ticket: await c.next('ticket') }
}
const hand = (hand: Hand, n = 1) => ({ type: 'hand', round: 1, n, hand }) as const

test('a hand is not sent to the opponent before both have chosen', async () => {
  const a = await sit('', entry)
  const { code } = a.ticket
  const b = await sit(code, { ...entry, name: 'Linh', code })
  await a.state((s) => s.online.length === 2)
  a.act({ type: 'start', limit: 1 })
  await b.state((s) => s.room.rounds.length === 1)
  a.act(hand('paper'))
  const waiting = await b.state((s) => !!s.room.rounds[0]?.games[0]?.toss?.ready)
  expect(JSON.stringify(waiting)).not.toContain('paper')
  b.act({ type: 'move', round: 1, ply: 0, i: 112 })
  expect((await b.next('notice')).message).toContain('không hợp lệ')
  b.act(hand('scissors'))
  for (const p of [a, b]) {
    const s = await p.state((s) => !!s.room.rounds[0]?.games[0]?.toss?.until)
    const game = s.room.rounds[0]!.games[0]!
    expect(game.toss!.picks).toEqual({ X: 'scissors', O: 'paper' })
    expect(game.X === s.me).toBe(p === b)
    expect(game.deadline - s.now).toBeGreaterThan(32000)
  }
  a.ws.close()
  b.ws.close()
})

test('rooms refuse other sites, unknown codes, forged tickets and junk', async () => {
  expect(await dial('/ws', 'https://example.com').opened).toBe(false)
  expect(await dial('/ws/abc').opened).toBe(false)
  const list = (origin: string) =>
    fetch(base.replace(/^ws/, 'http') + '/rooms', { headers: { origin } })
  expect((await list('https://example.com')).status).toBe(403)
  expect((await list(site)).headers.get('access-control-allow-origin')).toBe(site)
  const lost = dial('/ws/ZZZZZZ')
  await lost.opened
  lost.enter({ ...entry, code: 'ZZZZZZ' })
  expect((await lost.next('notice')).message).toContain('Không tìm thấy phòng')

  const host = await sit('', entry)
  const { code } = host.ticket
  expect(code).toMatch(/^[A-Z2-9]{6}$/)
  const guest = dial('/ws/' + code)
  await guest.opened
  guest.ws.send('{')
  guest.ws.send('null')
  guest.act({ type: 'start', limit: 1 })
  guest.enter({ ...entry, code, token: 'x'.repeat(64) })
  expect((await guest.next('notice')).message).toContain('hết hạn')
  guest.enter({ ...entry, code })
  expect((await guest.next('notice')).message).toContain('đã có trong phòng')
  guest.enter({ ...entry, name: 'Linh', code })
  await guest.next('ticket')
  guest.act({ type: 'start', limit: 1 })
  expect((await guest.next('notice')).message).toContain('không hợp lệ')
  const lobby = await host.state((s) => s.room.players.length === 2)
  expect(JSON.stringify(lobby)).not.toContain(host.ticket.token)
  host.act({ type: 'remove', id: lobby.room.players[1]!.id })
  await guest.next('left')
  const big = dial('/ws/' + code)
  await big.opened
  const closed = new Promise<number>((done) => (big.ws.onclose = (e) => done(e.code)))
  big.ws.send('x'.repeat(5000))
  expect(await closed).toBe(1009)
  host.act({ type: 'leave' })
  await host.next('left')
})

test('an idle room keeps its seats, move clock and next round', async () => {
  test.setTimeout(95000)
  const a = await sit('', entry)
  const { code } = a.ticket
  const b = await sit(code, { ...entry, name: 'Linh', code })
  const c = await sit(code, { ...entry, name: 'Tuấn', code })
  await a.state((s) => s.online.length === 3)
  a.act({ type: 'start', limit: 2 })
  // No traffic from here on, so only the alarm can move the tournament along: first the
  // toss that nobody answers, then the move, then the next round.
  const drawn = (await a.state((s) => s.room.rounds.length === 1)).room.rounds[0]!.games[0]!
  const tossed = await a.state((s) => !!s.room.rounds[0]?.games[0]?.toss?.until, 20000)
  const { X, toss, deadline } = tossed.room.rounds[0]!.games[0]!
  expect(tossed.now - drawn.deadline).toBeLessThan(3000)
  expect(X).toBe(drawn.X)
  expect(toss!.picks).toEqual({})
  for (const p of [a, b, c]) {
    const s = await p.state((s) => !!s.room.rounds[0]?.games[0]?.result, 40000)
    expect(s.room.rounds[0]!.games[0]).toMatchObject({ result: 'O', reason: 'time' })
    expect(s.now).toBeGreaterThanOrEqual(deadline)
    expect(s.now - deadline).toBeLessThan(3000)
  }
  for (const p of [a, b, c]) {
    const s = await p.state((s) => s.room.rounds.length === 2, 16000)
    expect(s.online).toHaveLength(3)
  }
  for (const p of [a, b, c]) p.ws.close()
})

test('lobby host seat passes on, and the ticket restores the player', async () => {
  const host = await sit('', entry)
  const { code, token } = host.ticket
  const guest = await sit(code, { ...entry, name: 'Linh', code })
  const first = await guest.state((s) => s.online.length === 2)
  host.ws.close()
  await guest.state((s) => s.online.length === 1)
  const passed = await guest.state((s) => s.room.players[0]!.id === first.me, 20000)
  expect(passed.room.players).toHaveLength(2)
  const back = await sit(code, { ...entry, name: '', code, token })
  expect((await back.state(() => true)).me).toBe(first.room.players[0]!.id)
  // The same ticket in a second tab replaces the first one.
  const twin = await sit(code, { ...entry, name: '', code, token })
  await back.next('left')
  expect((await twin.state(() => true)).online).toHaveLength(2)
  twin.ws.close()
  guest.ws.close()
})

test('a dropped connection returns to the same game', async ({ browser }) => {
  const sockets: WebSocketRoute[] = []
  const a = await browser.newPage()
  await a.routeWebSocket(/\/ws(\/|$)/, (ws) => {
    ws.connectToServer()
    sockets.push(ws)
  })
  await a.goto('./')
  await a.getByRole('button', { name: '2D', exact: true }).click()
  await a.getByRole('button', { name: 'Giải Thụy Sĩ online' }).click()
  await a.getByLabel('Tên của bạn').fill('Minh')
  await a.getByRole('button', { name: 'Mở phòng' }).click()
  const link = await a.getByLabel('Liên kết mời').inputValue()
  const code = link.slice(-6)
  const b = await sit(code, { ...entry, name: 'Linh', code })
  await a.getByRole('button', { name: 'Bắt đầu giải' }).click()
  await b.state((s) => s.room.rounds.length === 1)
  await a.getByRole('button', { name: 'Bao', exact: true }).click()
  b.act(hand('paper'))
  await b.state((s) => s.room.rounds[0]!.games[0]!.toss?.n === 2)
  await a.getByRole('button', { name: 'Kéo', exact: true }).click()
  b.act(hand('rock', 2))
  const { room, me } = await b.state((s) => !!s.room.rounds[0]!.games[0]!.toss?.until)
  expect(room.rounds[0]!.games[0]!.X).toBe(me)
  b.act({ type: 'move', round: 1, ply: 0, i: 112 })
  await b.state((s) => s.room.rounds[0]!.games[0]!.moves.length === 1)
  // The page loses its side only: the server still holds the old socket.
  await sockets[0]!.close()
  await expect.poll(() => sockets.length, { timeout: 10000 }).toBe(2)
  await expect(a.locator('.flat button').nth(112)).toHaveText('X')
  await a.locator('.flat button').nth(113).click()
  await expect(a.locator('.flat button').nth(113)).toHaveText('O')
  await b.state((s) => s.room.rounds[0]!.games[0]!.moves.length === 2)
  b.ws.close()
  await a.close()
})
