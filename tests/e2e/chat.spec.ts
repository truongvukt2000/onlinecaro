import { test, expect, type Browser, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const input = (p: Page) => p.getByLabel('Nhắn tin trong trận')
const lines = (p: Page) => p.locator('.chat-text')
const launch = (p: Page) => button(p, 'Chat trong trận')
async function shot(p: Page, name: string) {
  await p.mouse.move(0, 0)
  await p.screenshot({
    path: 'docs/screenshots/chat-' + name + '.png',
    animations: 'disabled',
    fullPage: false,
  })
}

async function write(p: Page, text: string) {
  await input(p).fill(text)
  await expect(button(p, 'Gửi tin nhắn')).toBeEnabled()
  await input(p).press('Enter')
  await expect(input(p)).toHaveValue('')
  await expect(lines(p).last()).toHaveText(text)
}

async function create(browser: Browser, pages: Page[], n: number, errors: string[]) {
  let link = ''
  for (const [i, name] of ['Minh', 'Linh', 'An', 'Vy', 'Quân'].slice(0, n).entries()) {
    const p = await browser.newPage({
      viewport: i === 1 ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: i === 1,
      isMobile: i === 1,
    })
    pages.push(p)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(link || './')
    if (!link) {
      await expect(launch(p)).toHaveCount(0)
      await button(p, 'Giải Thụy Sĩ online').click()
      await p.getByLabel('Hiện phòng trong danh sách').uncheck()
      await p.getByRole('radio', { name: n === 2 ? 'BO3' : 'BO1' }).check()
    }
    await p.getByLabel('Tên của bạn').fill(name)
    await button(p, link ? 'Tham gia' : 'Mở phòng').click()
    await expect(p.locator('.invite')).toBeVisible({ timeout: 18000 })
    link = await p.getByLabel('Liên kết mời').inputValue()
    await expect(launch(p)).toHaveCount(0)
  }
  const viewer = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  viewer.on('pageerror', (e) => errors.push(e.message))
  pages.push(viewer)
  await viewer.goto(link.replace('#', '#watch/'))
  await expect(viewer.locator('.league-head')).toContainText('KHÁN GIẢ', { timeout: 18000 })
  const host = pages[0]!
  if (n > 2) await host.getByLabel('Số vòng').selectOption('1')
  await button(host, 'Bắt đầu giải').click()
  await expect(viewer.locator('.series')).toBeVisible({ timeout: 15000 })
  return viewer
}
async function openChat(p: Page) {
  await expect(launch(p)).toBeVisible()
  if ((await launch(p).getAttribute('aria-expanded')) === 'false') await launch(p).click()
  await expect(input(p)).toBeVisible()
  await expect(button(p, 'Gửi 👏')).toBeEnabled()
}
async function concede(p: Page) {
  p.once('dialog', (d) => d.accept())
  await button(p, 'Đầu hàng').click()
}

async function checkDesktopLayout(p: Page, action: string, minLogHeight: number) {
  await expect(p.locator('header .series')).toBeVisible()
  await expect(p.locator('header').getByRole('button', { name: 'Xếp hạng' })).toBeVisible()
  await expect(p.locator('#turn-line').getByRole('button', { name: action })).toBeVisible()
  await expect(lines(p).last()).toBeInViewport({ ratio: 0.95 })
  await expect(button(p, 'Gửi tin nhắn')).toBeInViewport({ ratio: 1 })
  const layout = await p.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
    const mid = (s: string) => box(s).left + box(s).width / 2
    const header = ['.brand', '.series', 'header .tournament', 'nav'].map(box)
    return {
      overlaps: header.some((r, i) => i > 0 && r.left < header[i - 1]!.right),
      scoreOffset: Math.abs(mid('.series') - mid('.viewport')),
      rankOffset: Math.abs(mid('header .tournament') - mid('aside')),
      actionGap: box('#turn-line button').left - box('aside h1').right,
      chatHeight: box('.chat-log').height,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }
  })
  expect(layout.overlaps).toBe(false)
  expect(layout.overflow).toBe(0)
  expect(layout.actionGap).toBeGreaterThan(0)
  expect(layout.chatHeight).toBeGreaterThanOrEqual(minLogHeight)
  if (p.viewportSize()!.width >= 1200) {
    expect(layout.scoreOffset).toBeLessThan(1)
    expect(layout.rankOffset).toBeLessThan(1)
  }
}

test('both players and a spectator chat through a BO3 without touching moves or leaking into the rematch', async ({
  browser,
}) => {
  test.setTimeout(100000)
  const all: Page[] = [],
    errors: string[] = []
  try {
    const viewer = await create(browser, all, 2, errors)
    const [a, b] = all
    await expect(button(viewer, 'Búa')).toHaveCount(0)
    await expect(button(viewer, 'Đầu hàng')).toHaveCount(0)
    await button(a, 'Búa').click()
    await button(b, 'Kéo').click()
    await openChat(a)
    await openChat(viewer)
    await expect(launch(b)).toHaveAttribute('aria-expanded', 'false')
    await write(a, 'Chúc bạn chơi vui nhé! 👋')
    await expect(launch(b).locator('.badge')).toHaveText('1')
    await expect(lines(viewer)).toHaveText(['Chúc bạn chơi vui nhé! 👋'])
    await openChat(b)
    await expect(launch(b).locator('.badge')).toHaveCount(0)
    await input(b).fill('Cảm ơn Minh!')
    await button(b, 'Gửi 👏').click()
    await expect(lines(a).last()).toHaveText('👏')
    await expect(input(b)).toHaveValue('Cảm ơn Minh!')
    await button(b, 'Gửi tin nhắn').click()
    await expect(lines(viewer).last()).toHaveText('Cảm ơn Minh!')
    await write(viewer, 'Cố lên cả hai! 🔥')
    await expect(a.locator('.chat-line .viewer')).toContainText('Khán giả')
    await expect(a.locator('.chat-line .viewer')).toHaveCount(1)
    await expect(lines(b)).toHaveCount(4)
    for (const p of all) await expect(p.locator('.toss')).toHaveCount(0, { timeout: 7000 })
    await expect(a.locator('h1')).toContainText('Lượt bạn')
    await expect(a.locator('.eyebrow')).toContainText('0 NƯỚC')
    await button(b, 'Đóng chat').click()
    for (const p of [a, b]) await button(p, '2D').click()
    await a.locator('.flat button').nth(112).click()
    await expect(b.locator('.flat button').nth(112)).toHaveText('X')
    await b.locator('.flat button').nth(97).tap()
    await expect(button(b, 'Đặt quân O')).toBeEnabled()
    await button(viewer, 'Gửi ❤️').click()
    await expect(lines(a).last()).toHaveText('❤️')
    await expect(button(b, 'Đặt quân O')).toBeEnabled()
    await button(b, 'Đặt quân O').click()
    await expect(a.locator('.flat button').nth(97)).toHaveText('O')
    for (const [j, i] of [111, 98, 113, 114, 95, 127].entries()) {
      const p = j % 2 ? b : a
      await p.locator('.flat button').nth(i).click()
      if (p === b) await button(p, 'Đặt quân O').click()
    }
    await expect(viewer.locator('aside .eyebrow')).toContainText('8 NƯỚC')
    await write(a, 'Suýt nữa là được rồi 😄')
    await write(viewer, 'Ván này căng quá! 👀')
    await expect(lines(a)).toHaveCount(7)
    await openChat(b)
    await expect(lines(b)).toHaveCount(7)
    await a.setViewportSize({ width: 1755, height: 954 })
    await checkDesktopLayout(a, 'Đầu hàng', 320)
    await checkDesktopLayout(viewer, 'Rời phòng', 245)
    await shot(a, 'player')
    await shot(b, 'mobile')
    await shot(viewer, 'viewer')
    await expect(button(viewer, 'Đầu hàng')).toHaveCount(0)
    await input(a).fill('Tin nháp đang gõ')
    for (const width of [1600, 1200, 1024, 761]) {
      await a.setViewportSize({ width, height: 768 })
      await checkDesktopLayout(a, 'Đầu hàng', 220)
    }
    await a.getByRole('log').evaluate((log) => (log.scrollTop = 0))
    await expect(lines(a).first()).toBeInViewport({ ratio: 0.95 })
    await a.setViewportSize({ width: 1280, height: 720 })
    await expect(lines(a).first()).toBeInViewport({ ratio: 0.95 })
    await expect(lines(a).last()).not.toBeInViewport()
    await a.setViewportSize({ width: 760, height: 844 })
    await expect(a.locator('aside .series')).toBeVisible()
    await expect(a.locator('.actions')).toContainText('Đầu hàng')
    await expect(a.locator('.actions')).toContainText('Xếp hạng')
    await expect(launch(a)).toHaveAttribute('aria-expanded', 'false')
    await a.setViewportSize({ width: 1440, height: 900 })
    await checkDesktopLayout(a, 'Đầu hàng', 280)
    await expect(input(a)).toHaveValue('Tin nháp đang gõ')
    await input(a).clear()
    await expect(lines(a)).toHaveCount(7)
    for (const width of [320, 360, 390]) {
      await b.setViewportSize({ width, height: 740 })
      await expect(button(b, 'Gửi tin nhắn')).toBeInViewport()
      expect(await b.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await b.setViewportSize({ width: 390, height: 844 })
    await b.reload()
    await openChat(b)
    await expect(lines(b)).toHaveCount(7)
    await expect(lines(b).first()).toHaveText('Chúc bạn chơi vui nhé! 👋')
    await expect(b.locator('.chat-line.mine')).toHaveCount(2)
    await write(b, '<b>Ô này hay đấy!</b>')
    await expect(lines(a).last()).toHaveText('<b>Ô này hay đấy!</b>')
    await expect(a.locator('.chat-text b')).toHaveCount(0)
    await button(b, 'Đóng chat').click()
    await concede(b)
    await button(b, 'Đi trước').click()
    await expect(a.locator('.series')).toContainText('Ván 2')
    await expect(lines(a)).toHaveCount(8)
    await openChat(b)
    await write(b, 'Đến lượt mình rồi!')
    await expect(viewer.locator('.chat-line').last().locator('.sender.X')).toContainText('Linh')
    await button(b, 'Đóng chat').click()
    await concede(b)
    await button(a, 'Kết quả giải').click()
    await button(a, 'Bắt đầu lại').click()
    await expect(viewer.locator('.invite')).toBeVisible()
    await expect(launch(viewer)).toHaveCount(0)
    await button(a, 'Bắt đầu giải').click()
    await openChat(a)
    await openChat(viewer)
    await expect(lines(a)).toHaveCount(0)
    await expect(lines(viewer)).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await Promise.all(all.map((p) => p.context().close()))
  }
})

// Observe the browser's real decoded samples. Board oscillators are a separate sound path.
type VoiceWindow = Window & { clips?: number[] }
function observeVoicePlayback() {
  const start = AudioBufferSourceNode.prototype.start
  const clips: number[] = []
  ;(window as VoiceWindow).clips = clips
  AudioBufferSourceNode.prototype.start = function (...args) {
    start.apply(this, args)
    const buffer = this.buffer
    if (
      buffer &&
      this.context.state === 'running' &&
      buffer.getChannelData(0).some((n) => Math.abs(n) > 0.02)
    )
      clips.push(Math.round(buffer.duration * 1000))
  }
}
const heard = (p: Page) => p.evaluate(() => (window as VoiceWindow).clips ?? [])
const picker = (p: Page) => button(p, 'Chọn câu thoại')
const submitVoice = (p: Page) => button(p, 'Gửi câu thoại')

test('six Vietnamese voices preview privately, play once per table and respect both sound switches', async ({
  browser,
}) => {
  test.setTimeout(95000)
  const all: Page[] = [],
    errors: string[] = []
  try {
    const viewer = await create(browser, all, 2, errors)
    const [a, b] = all
    await button(a, 'Búa').click()
    await button(b, 'Kéo').click()
    for (const p of all) {
      await p.addInitScript(observeVoicePlayback)
      await p.evaluate(observeVoicePlayback)
      await expect(p.locator('.toss')).toHaveCount(0, { timeout: 8000 })
      await button(p, '2D').click()
    }
    await openChat(a)
    await openChat(viewer)
    await input(a).fill('Chờ xíu nhé')
    await picker(a).click()
    await expect(submitVoice(a)).toBeDisabled()
    const choices = a.locator('#voice-picker .phrase')
    await expect(choices).toHaveCount(6)
    for (let i = 0; i < 6; i++) {
      await choices.nth(i).click()
      await expect.poll(() => heard(a)).toHaveLength(i + 1)
    }
    const clips = await heard(a)
    expect(new Set(clips).size).toBe(6)
    expect(clips.every((ms) => ms > 500 && ms < 2500)).toBe(true)
    expect(await heard(b)).toEqual([])
    expect(await heard(viewer)).toEqual([])
    await expect(lines(viewer)).toHaveCount(0)
    await shot(a, 'voice-picker')
    await submitVoice(a).click()
    await expect(input(a)).toHaveValue('Chờ xíu nhé')
    await expect.poll(() => heard(a)).toEqual([...clips, clips[5]])
    await picker(a).click()
    await choices.first().click()
    await expect(submitVoice(a)).toBeDisabled()
    await choices.first().press('Escape')
    await expect(picker(a)).toBeFocused()
    await expect(launch(b).locator('.badge')).toHaveText('1')
    for (const p of [viewer, b]) {
      await expect.poll(() => heard(p)).toEqual([clips[5]])
      await expect(lines(p)).toHaveText(['Thua đi cưng'])
    }
    await button(viewer, 'Nghe lại Thua đi cưng').click()
    await expect.poll(() => heard(viewer)).toHaveLength(2)
    expect(await heard(b)).toHaveLength(1)
    await picker(viewer).click()
    await button(viewer, 'Tắt giọng chat').click()
    await button(viewer, 'Đóng bảng câu thoại').click()
    await button(a, 'Tắt âm thanh').click()
    const beforeMute = await heard(a)
    await openChat(b)
    await input(b).fill('Tin nhắn riêng của mình')
    await picker(b).tap()
    await button(b, 'Nhanh cái tay lên!').tap()
    await expect.poll(() => heard(b)).toEqual([clips[5], clips[1]])
    await shot(b, 'voice-mobile')
    for (const width of [320, 360, 390]) {
      await b.setViewportSize({ width, height: 740 })
      await expect(submitVoice(b)).toBeInViewport({ ratio: 1 })
      expect(await b.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await submitVoice(b).tap()
    await expect(input(b)).toHaveValue('Tin nhắn riêng của mình')
    await expect.poll(() => heard(b)).toEqual([clips[5], clips[1], clips[1]])
    for (const p of [viewer, a]) {
      await expect(lines(p).last()).toHaveText('Nhanh cái tay lên!')
      await expect(button(p, 'Nghe lại Nhanh cái tay lên!')).toBeDisabled()
    }
    expect(await heard(a)).toEqual(beforeMute)
    expect(await heard(viewer)).toHaveLength(2)
    await button(a, 'Bật âm thanh').click()
    await button(b, 'Đóng chat').tap()
    await viewer.reload()
    await openChat(viewer)
    await expect(lines(viewer)).toHaveCount(2)
    await picker(viewer).click()
    await button(viewer, 'Bật giọng chat').click()
    await button(viewer, 'Lêu lêu').click()
    await expect.poll(() => heard(viewer)).toEqual([clips[2]])
    await submitVoice(viewer).click()
    await expect(a.locator('.chat-line .viewer')).toHaveCount(1)
    await expect.poll(() => heard(a)).toEqual([...beforeMute, clips[2]])
    await expect.poll(() => heard(viewer)).toEqual([clips[2], clips[2]])
    await expect.poll(() => heard(b)).toEqual([clips[5], clips[1], clips[1], clips[2]])
    await write(a, 'Gà vãi!')
    await expect(lines(b)).toHaveCount(4)
    await expect(b.locator('.voice-line')).toHaveCount(3)
    await expect(a.locator('.eyebrow')).toContainText('0 NƯỚC')
    await a.locator('.flat button').nth(112).click()
    await expect(viewer.locator('aside .eyebrow')).toContainText('1 NƯỚC')
    expect(await heard(b)).toHaveLength(4)
    await shot(viewer, 'voice-table')
    await b.reload()
    await openChat(b)
    await expect(b.locator('.voice-line')).toHaveCount(3)
    await button(b, 'Nghe lại Lêu lêu').tap()
    await expect.poll(() => heard(b)).toEqual([clips[2]])
    expect(errors).toEqual([])
  } finally {
    await Promise.all(all.map((p) => p.context().close()))
  }
})

test('tables have separate chat for spectators, waiting players and byes, and the final starts fresh', async ({
  browser,
}) => {
  test.setTimeout(100000)
  const all: Page[] = [],
    errors: string[] = []
  try {
    const viewer = await create(browser, all, 5, errors)
    const players = all.slice(0, 5)
    const tables: Page[][] = [[], []]
    let idle: Page | undefined
    for (const p of players) {
      await p.setViewportSize({ width: 1280, height: 800 })
      await expect(p.locator('.series, .rest')).toHaveCount(1)
      if (await p.locator('.rest').count()) {
        idle = p
        continue
      }
      await openChat(p)
      const i = Number((await p.locator('.chat-head').innerText()).match(/Bàn (\d)/)?.[1]) - 1
      tables[i]!.push(p)
    }
    expect(idle).toBeDefined()
    expect(tables.map((t) => t.length)).toEqual([2, 2])
    const [a, b] = tables[0]!,
      [x, y] = tables[1]!
    for (const [p, q] of tables) {
      await button(p, 'Búa').click()
      await button(q, 'Kéo').click()
    }
    await openChat(viewer)
    await write(a, 'Chào bàn một!')
    await write(x, 'Chào bàn hai!')
    await expect(lines(b)).toHaveText(['Chào bàn một!'])
    await expect(lines(y)).toHaveText(['Chào bàn hai!'])
    await expect(lines(viewer)).toHaveText(['Chào bàn một!'])
    await input(viewer).fill('Tin nháp bàn 1')
    await viewer.getByLabel('Chọn bàn để xem').selectOption('1')
    await expect(lines(viewer)).toHaveText(['Chào bàn hai!'])
    await expect(input(viewer)).toHaveValue('')
    await write(viewer, 'Bàn hai cố lên!')
    await expect(lines(x).last()).toHaveText('Bàn hai cố lên!')
    await expect(lines(a)).toHaveText(['Chào bàn một!'])
    await button(idle!, 'Xem bàn 2').click()
    await openChat(idle!)
    await expect(lines(idle!)).toHaveText(['Chào bàn hai!', 'Bàn hai cố lên!'])
    await write(idle!, 'Mình được nghỉ, qua cổ vũ đây!')
    await expect(x.locator('.chat-line .watching')).toHaveCount(1)
    await expect(b.locator('.toss')).toHaveCount(0, { timeout: 7000 })
    await concede(b)
    await button(a, 'Xem trận khác').click()
    await expect(lines(a)).toHaveText([
      'Chào bàn hai!',
      'Bàn hai cố lên!',
      'Mình được nghỉ, qua cổ vũ đây!',
    ])
    await write(a, 'Vừa đánh xong, mình xem với!')
    await expect(lines(y)).toHaveCount(4)
    await expect(lines(b)).toHaveText(['Chào bàn một!'])
    // A finished seat and a player on table 2 send at the same time. All
    // listeners on that table should hear both clips, nobody on table 1 should.
    for (const p of [b, y, viewer, idle!]) await p.evaluate(observeVoicePlayback)
    await Promise.all([picker(a).click(), picker(x).click()])
    await button(a, 'Suy nghĩ lâu thế!').click()
    await button(x, 'Chết mày nè').click()
    await Promise.all([submitVoice(a).click(), submitVoice(x).click()])
    await expect(viewer.locator('.voice-line')).toHaveCount(2)
    for (const p of [y, viewer, idle!]) {
      await expect.poll(() => heard(p)).toHaveLength(2)
      expect(new Set(await heard(p)).size).toBe(2)
    }
    expect(await heard(b)).toEqual([])
    await button(a, 'Về bàn của tôi').click()
    await expect(lines(a)).toHaveText(['Chào bàn một!'])
    await viewer.getByLabel('Chọn bàn để xem').selectOption('0')
    await expect(lines(viewer)).toHaveText(['Chào bàn một!'])
    await viewer.getByLabel('Chọn bàn để xem').selectOption('1')
    await expect(viewer.locator('.voice-line')).toHaveCount(2)
    expect(await heard(viewer)).toHaveLength(2)
    await concede(y)
    await expect(viewer.locator('.series')).toContainText('Chung kết · BO1', { timeout: 19500 })
    await openChat(viewer)
    await expect(lines(viewer)).toHaveCount(0)
    await write(viewer, 'Cùng xem chung kết nhé!')
    for (const p of players) await expect(lines(p)).toHaveText(['Cùng xem chung kết nhé!'])
    expect(errors).toEqual([])
  } finally {
    await Promise.all(all.map((p) => p.context().close()))
  }
})
