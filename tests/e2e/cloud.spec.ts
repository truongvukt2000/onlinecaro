import { test, expect, type WebSocketRoute } from '@playwright/test'
import type { Action, Entry, Snapshot } from '../../src/game/swiss'
import { channelFor } from '../../src/game/chat'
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

test('match chat sends only to subscribers and spectators cannot impersonate, play or edit the room', async () => {
  const owner = await sit('', { ...entry, format: 'bo1' })
  const { code } = owner.ticket
  const all = [
    owner,
    ...(await Promise.all(
      ['An', 'Mai', 'Linh'].map((name) => sit(code, { ...entry, code, name })),
    )),
  ]
  const watch = dial('/ws/' + code)
  try {
    expect(await watch.opened).toBe(true)
    watch.enter({ ...entry, watch: true, code })
    await watch.state((s) => s.viewers === 1)
    owner.act({ type: 'start', limit: 1 })
    const players = await Promise.all(all.map((p) => p.state((s) => s.room.rounds.length === 1)))
    const room = players[0]!.room
    const games = room.rounds[0]!.games
    const first = channelFor(room, 0),
      second = channelFor(room, 1)
    const at = (id: string) => all[players.findIndex((p) => p.me === id)]!
    const a = at(games[0]!.X),
      b = at(games[0]!.O),
      c = at(games[1]!.X)
    const join = async (p: ReturnType<typeof dial>, channel: string) => {
      p.act({ type: 'chat', channel })
      const r = await p.next('chat')
      return r.event
    }
    expect(await join(a, second)).toMatchObject({ kind: 'error' })
    for (const p of [a, b, watch])
      expect(await join(p, first)).toMatchObject({ kind: 'history', lines: [] })
    expect(await join(c, second)).toMatchObject({ kind: 'history', lines: [] })
    a.act({ type: 'chat', channel: first, voice: 'nhanh-cai-tay-len' })
    for (const p of [a, b, watch]) {
      expect((await p.next('chat')).event).toMatchObject({
        kind: 'line',
        channel: first,
        line: {
          voice: 'nhanh-cai-tay-len',
          text: 'Nhanh cái tay lên!',
          author: games[0]!.X,
          seq: 1,
        },
      })
    }
    a.act({ type: 'chat', channel: first, voice: 'ga-vai' })
    expect((await a.next('chat')).event).toMatchObject({
      kind: 'error',
      message: expect.stringContaining('3 giây'),
    })
    watch.act({
      type: 'chat',
      channel: first,
      text: 'Chúc may mắn!',
      name: 'Minh',
      role: 'X',
      author: games[0]!.X,
    } as Action)
    for (const p of [a, b, watch]) {
      const { event } = await p.next('chat')
      expect(event).toMatchObject({
        kind: 'line',
        channel: first,
        line: {
          text: 'Chúc may mắn!',
          role: 'viewer',
          name: expect.stringMatching(/^Khán giả /),
          seq: 2,
        },
      })
      expect(JSON.stringify(event)).not.toContain(owner.ticket.token)
    }
    expect(await join(watch, second)).toMatchObject({ kind: 'history', lines: [] })
    a.act({ type: 'chat', channel: first, text: 'Cảm ơn!' })
    expect((await b.next('chat')).event).toMatchObject({
      kind: 'line',
      channel: first,
      line: { text: 'Cảm ơn!' },
    })
    // The first packet seen by either subscriber since switching must belong to table 2.
    c.act({ type: 'chat', channel: second, text: '👋' })
    for (const p of [c, watch])
      expect((await p.next('chat')).event).toMatchObject({
        kind: 'line',
        channel: second,
        line: { text: '👋', seq: 1 },
      })
    watch.act({ type: 'chat', channel: first, text: 'old' })
    expect((await watch.next('chat')).event.kind).toBe('error')
    for (const text of [' ', 'x'.repeat(201)]) {
      watch.act({ type: 'chat', channel: second, text })
      expect((await watch.next('chat')).event.kind).toBe('error')
    }
    watch.act({ type: 'move', round: 1, ply: 0, i: 112 })
    expect((await watch.next('notice')).message).toContain('chỉ được xem')
    watch.act({ type: 'format', format: 'bo3', edition: 1 })
    expect((await watch.next('notice')).message).toContain('chỉ được xem')
    a.act(hand('paper'))
    const after = await b.state((s) => !!s.room.rounds[0]?.games[0]?.toss?.ready)
    expect(after.room.rounds[0]!.games[0]!.deadline).toBe(games[0]!.deadline)
    expect(after.room.rounds[0]!.games[0]!.moves).toEqual([])
    expect(JSON.stringify(after)).not.toContain('Chúc may mắn!')
    expect(JSON.stringify(after)).not.toContain('paper')
  } finally {
    for (const p of [...all, watch]) p.ws.close()
  }
})

test('spectator sockets cannot play or recover a seat through a watch link', async () => {
  const a = await sit('', entry)
  const { code, token } = a.ticket
  const b = await sit(code, { ...entry, name: 'An', code })
  const watch = dial('/ws/' + code)
  expect(await watch.opened).toBe(true)
  watch.enter({ ...entry, code, watch: true, token })
  const snapshot = await watch.state((s) => s.viewers === 1)
  expect(snapshot.online).toHaveLength(2)
  expect(snapshot.room.players).toHaveLength(2)
  expect(snapshot.online).not.toContain(snapshot.me)
  expect(JSON.stringify(snapshot)).not.toContain(token)
  const readOnly = async (action: Action) => {
    watch.act(action)
    expect((await watch.next('notice')).message).toContain('chỉ được xem')
  }
  await readOnly({ type: 'start', limit: 1 })
  await readOnly({ type: 'format', format: 'bo1', edition: 0 })
  b.act({ type: 'format', format: 'bo1', edition: 0 })
  expect((await b.next('notice')).message).toContain('không hợp lệ')
  await readOnly({ type: 'remove', id: snapshot.room.players[0]!.id })
  await readOnly({ type: 'bot', level: 'hard' })
  a.act({ type: 'start', limit: 1 })
  await watch.state((s) => !!s.room.rounds[0]?.final)
  a.act({ type: 'format', format: 'bo1', edition: 1 })
  expect((await a.next('notice')).message).toContain('không hợp lệ')
  await readOnly(hand('paper'))
  a.act(hand('paper'))
  await b.state((s) => !!s.room.rounds[0]?.games[0]?.toss?.ready)
  expect(JSON.stringify(watch.seen)).not.toContain('paper')
  b.act(hand('rock'))
  const opened = await watch.state((s) => !!s.room.rounds[0]?.games[0]?.toss?.until)
  expect(opened.room.rounds[0]!.games[0]!.toss!.picks).toEqual({ X: 'paper', O: 'rock' })
  await readOnly({ type: 'move', round: 1, ply: 0, i: 99 })
  await readOnly({ type: 'resign', round: 1 })
  a.act({ type: 'move', round: 1, ply: 0, i: 112 })
  await watch.state((s) => s.room.rounds[0]?.games[0]?.moves[0]?.i === 112)
  for (let game = 1; game <= 3; game++) {
    b.act({ type: 'resign', round: 1, game })
    if (game < 3) {
      await watch.state(
        (s) =>
          s.room.rounds[0]?.games[0]?.series?.game === game &&
          !!s.room.rounds[0]?.games[0]?.series?.between,
      )
      await readOnly({ type: 'choose', round: 1, game, side: 'X' })
      a.act({ type: 'choose', round: 1, game, side: 'X' })
      expect((await a.next('notice')).message).toContain('không hợp lệ')
      b.act({ type: 'choose', round: 1, game, side: 'O' })
      await b.state((s) => s.room.rounds[0]?.games[0]?.series?.game === game + 1)
    }
  }
  await watch.state((s) => s.room.finished)
  await readOnly({ type: 'restart', edition: 1 })
  b.act({ type: 'restart', edition: 1 })
  expect((await b.next('notice')).message).toContain('không hợp lệ')
  a.act({ type: 'restart', edition: 1 })
  await watch.state((s) => s.room.rounds.length === 0 && s.room.players.length === 2)
  b.act({ type: 'leave' })
  await b.next('left')
  a.act({ type: 'leave' })
  await a.next('left')
  await watch.next('left')
  for (const p of [a, b, watch]) p.ws.close()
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

test('a full room still takes 16 spectators who see all eight boards', async () => {
  test.skip(
    !!process.env.ROOMS_URL,
    'Run the 33-connection capacity check on the local worker only',
  )
  const owner = await sit('', entry)
  const { code } = owner.ticket
  const players = [
    owner,
    ...(await Promise.all(
      Array.from({ length: 15 }, (_, i) => sit(code, { ...entry, code, name: 'P' + i })),
    )),
  ]
  const audience = Array.from({ length: 17 }, () => dial('/ws/' + code))
  try {
    const viewers = audience.slice(0, 16)
    for (const c of viewers) {
      expect(await c.opened).toBe(true)
      c.enter({ ...entry, code, watch: true })
    }
    const ready = await owner.state((s) => s.viewers === 16)
    expect(ready.room.players).toHaveLength(16)
    expect(ready.online).toHaveLength(16)
    const extra = audience[16]!
    await extra.opened
    extra.enter({ ...entry, code, watch: true })
    expect((await extra.next('notice')).message).toContain('đủ 16 khán giả')
    owner.act({ type: 'start', limit: 1 })
    const active = await Promise.all(players.map((p) => p.state((s) => s.room.rounds.length === 1)))
    const boards = active[0]!.room.rounds[0]!.games
    expect(boards).toHaveLength(8)
    const byId = new Map(active.map((s, i) => [s.me, players[i]!]))
    for (const m of boards) {
      byId.get(m.X)!.act(hand('rock'))
      byId.get(m.O)!.act(hand('scissors'))
    }
    await owner.state((s) => s.room.rounds[0]!.games.every((m) => !!m.toss?.until))
    for (const [i, m] of boards.entries()) byId.get(m.X)!.act({ type: 'move', round: 1, ply: 0, i })
    for (const c of viewers) {
      const live = await c.state(
        (s) => s.room.rounds[0]?.games.every((m, i) => m.moves[0]?.i === i) === true,
      )
      expect(live.online).toHaveLength(16)
      expect(live.viewers).toBe(16)
    }
  } finally {
    for (const p of [...players, ...audience]) p.ws.close()
  }
})

test('an idle room keeps its seats, move clock and next round', async () => {
  test.setTimeout(140000)
  const a = await sit('', entry)
  const { code } = a.ticket
  const b = await sit(code, { ...entry, name: 'Linh', code })
  const c = await sit(code, { ...entry, name: 'Tuấn', code })
  await a.state((s) => s.online.length === 3)
  a.act({ type: 'start', limit: 2 })
  // No traffic from here on, so only the alarm can move the tournament along: first the
  // toss, first loss, automatic choice, second loss, then the next round.
  const drawn = (await a.state((s) => s.room.rounds.length === 1)).room.rounds[0]!.games[0]!
  const tossed = await a.state((s) => !!s.room.rounds[0]?.games[0]?.toss?.until, 20000)
  const { X, toss, deadline } = tossed.room.rounds[0]!.games[0]!
  expect(tossed.now - drawn.deadline).toBeLessThan(3000)
  expect(X).toBe(drawn.X)
  expect(toss!.picks).toEqual({})
  for (const p of [a, b, c]) {
    const s = await p.state((s) => !!s.room.rounds[0]?.games[0]?.series?.between, 40000)
    expect(s.room.rounds[0]!.games[0]!.series?.between).toEqual({ result: 'O', reason: 'time' })
    expect(s.now).toBeGreaterThanOrEqual(deadline)
    expect(s.now - deadline).toBeLessThan(3000)
  }
  const second = await a.state((s) => s.room.rounds[0]?.games[0]?.series?.game === 2, 20000)
  expect(second.room.rounds[0]!.games[0]).toMatchObject({ X, series: { wins: { X: 0, O: 1 } } })
  const end = await a.state((s) => !!s.room.rounds[0]?.games[0]?.result, 40000)
  expect(end.room.rounds[0]!.games[0]).toMatchObject({
    result: 'O',
    reason: 'time',
    series: { wins: { X: 0, O: 2 } },
  })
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
