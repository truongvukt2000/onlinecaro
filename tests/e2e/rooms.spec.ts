import { test, expect, type Browser, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const live = process.env.TEST_PAGES === '1' || !!process.env.ROOMS_URL
// The test servers delete an empty room after 5 seconds, the public one after 2 minutes.
const grace = live ? 120000 : 5000
test.describe.configure({ timeout: 60000 + 2 * grace })
let n = 0
const unique = (name: string) => name + ' ' + process.pid + '-' + n++
async function lobby(browser: Browser, name = '') {
  const context = await browser.newContext()
  const p = await context.newPage()
  await p.goto('./')
  await button(p, '2D').click()
  await button(p, 'Giải Thụy Sĩ online').click()
  if (name) await p.getByLabel('Tên của bạn').fill(name)
  return p
}
const row = (p: Page, host: string) => p.locator('.rooms li', { hasText: 'Phòng của ' + host })
const refresh = (p: Page) => button(p, 'Tải lại danh sách').click()
const waiting = (p: Page) => p.getByRole('heading', { name: 'Phòng chờ' })
const code = async (p: Page) => (await p.getByLabel('Liên kết mời').inputValue()).slice(-6)

test('logo keeps an offline game, exits a toss and returns from online setup', async ({
  page: p,
}) => {
  await p.goto('./')
  await button(p, '2D').click()
  await button(p, 'Hai người').click()
  await button(p, 'Người 1').click()
  await button(p, 'Bắt đầu chơi').click()
  await p.locator('.flat button').nth(112).click()
  const home = button(p, 'Caro 3D · Về trang chủ')
  await home.press('Enter')
  await expect(button(p, 'Tiếp tục ván')).toBeVisible()
  await button(p, 'Oẳn tù tì').click()
  p.once('dialog', (d) => d.accept())
  await button(p, 'Bắt đầu chơi').click()
  await button(p, 'Bao').click()
  await home.click()
  await button(p, 'Giải Thụy Sĩ online').click()
  await p.locator('.logo').click()
  await button(p, 'Tiếp tục ván').click()
  await expect(p.locator('.flat button').nth(112)).toHaveText('X')
  await expect(p.locator('h1')).toHaveText('Lượt O')
})
test('watch a private room by code without a name, reload and leave without touching the player ticket', async ({
  browser,
}) => {
  const host = await lobby(browser, 'Hải')
  await host.getByLabel('Hiện phòng trong danh sách').uncheck()
  await button(host, 'Mở phòng').click()
  await expect(waiting(host)).toBeVisible()
  const id = await code(host)
  const link = await host.getByLabel('Liên kết mời').inputValue()
  const context = host.context()
  const watch = await context.newPage()
  await watch.setViewportSize({ width: 360, height: 740 })
  await watch.goto('./')
  await button(watch, 'Giải Thụy Sĩ online').click()
  await button(watch, 'Vào phòng').click()
  await watch.getByLabel('Tên của bạn').fill('')
  await watch.getByLabel('Mã phòng').fill(id)
  await button(watch, 'Xem với tư cách khán giả').click()
  await expect(watch.locator('.league-head')).toContainText('KHÁN GIẢ')
  await expect(watch.locator('.person')).toHaveCount(1)
  await expect(watch).toHaveURL(link.replace('#', '#watch/'))
  await watch.reload()
  await expect(watch.locator('.league-head')).toContainText('KHÁN GIẢ')
  await expect(button(host, 'Bắt đầu giải')).toBeDisabled()
  await button(host, 'Khó').click()
  await expect(button(host, 'Bắt đầu giải')).toBeEnabled()
  await expect(watch.locator('.person')).toHaveCount(2)
  await expect(watch.locator('.person button')).toHaveCount(0)
  expect(await watch.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await watch.locator('.brand').click()
  await expect(watch.locator('h1')).toHaveText('Thiết lập ván')
  await host.reload()
  await expect(button(host, 'Bắt đầu giải')).toBeEnabled({ timeout: 15000 })
  await host.locator('.brand').click()
  await expect(host.locator('h1')).toHaveText('Thiết lập ván')
  await context.close()
})

test('a person plays a tournament against bots', async ({ browser }) => {
  test.setTimeout(360000)
  const p = await lobby(browser, unique('Minh'))
  await p.getByLabel('Hiện phòng trong danh sách').uncheck()
  await button(p, 'Mở phòng').click()
  await expect(waiting(p)).toBeVisible({ timeout: 15000 })
  await expect(button(p, 'Bắt đầu giải')).toBeDisabled()
  for (const [i, level] of ['Dễ', 'Khó', 'Vừa', 'Dễ'].entries()) {
    await button(p, level).click()
    await expect(p.locator('.person')).toHaveCount(i + 2)
  }
  await expect(p.locator('.league-head')).toContainText('1 người, 4 máy')
  await button(p, 'Loại Máy dễ 2').click()
  await expect(p.locator('.person')).toHaveCount(4)
  await p.getByLabel('Số vòng').selectOption('1')
  await button(p, 'Bắt đầu giải').click()
  await expect(p.locator('.say')).toContainText('Chọn kéo, búa hoặc bao')
  await expect(p.locator('figure').last()).toContainText('Máy')
  // Draws repeat the toss, up to five times.
  await expect(async () => {
    if (await button(p, 'Búa').count()) await button(p, 'Búa').click({ timeout: 500 })
    await expect(p.locator('.flat')).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 40000 })
  for (let turn = 0; turn < 2; turn++) {
    await expect(p.locator('h1')).toContainText('Lượt bạn', { timeout: 10000 })
    const before = await p.locator('.flat button', { hasText: /[XO]/ }).count()
    // The bot may have taken the next cell, so look for a free one.
    await p.locator('.flat button[aria-disabled="false"]').first().click()
    await expect(p.locator('.flat button', { hasText: /[XO]/ })).toHaveCount(before + 2)
  }
  await expect(p.locator('.players')).not.toContainText('Mất mạng')
  p.once('dialog', (d) => d.accept())
  await button(p, 'Đầu hàng').click()
  await button(p, 'Đi sau').click()
  await expect(p.locator('.series')).toContainText('Ván 2')
  await expect(p.locator('.flat button').nth(112)).toHaveText('X')
  p.once('dialog', (d) => d.accept())
  await button(p, 'Đầu hàng').click()
  await expect(p.locator('.identity')).toContainText('Đang xem', { timeout: 150000 })
  await expect(p.locator('.series')).toContainText('Chung kết · BO5')
  await button(p, 'Kết quả giải').click({ timeout: 190000 })
  await expect(p.locator('.champ')).toContainText('Máy')
  await expect(p.locator('tbody tr')).toHaveCount(4)
  await expect(p.locator('.pair').first()).toContainText('thắng')
  await p.context().close()
})

test('rooms are listed, and one press enters', async ({ browser }) => {
  const [open, hidden] = [unique('Lan'), unique('Kim')]
  const a = await lobby(browser, open)
  await a.getByRole('radio', { name: 'BO1' }).check()
  await button(a, 'Mở phòng').click()
  await expect(waiting(a)).toBeVisible({ timeout: 15000 })
  await button(a, 'Vừa').click()
  const secret = await lobby(browser, hidden)
  await secret.getByLabel('Hiện phòng trong danh sách').uncheck()
  await button(secret, 'Mở phòng').click()
  await expect(waiting(secret)).toBeVisible({ timeout: 15000 })

  const b = await lobby(browser)
  await expect(row(b, open)).toContainText('1 người, 1 máy', { timeout: 15000 })
  await expect(row(b, open)).toContainText(await code(a))
  await expect(row(b, open)).toContainText('BO1')
  await expect(row(b, hidden)).toHaveCount(0)
  await expect(b.locator('.rooms')).not.toContainText(await code(secret))
  // Without a name the room is filled in and the name asked for.
  await row(b, open).getByRole('button', { name: 'Vào' }).click()
  await expect(b.getByLabel('Tên của bạn')).toBeFocused()
  await expect(b.getByLabel('Mã phòng')).toHaveValue(await code(a))
  const guest = unique('Tú')
  await b.keyboard.type(guest)
  await b.keyboard.press('Enter')
  await expect(b.locator('.person')).toHaveCount(3)
  await button(b, 'Rời phòng').click()
  await button(b, 'Giải Thụy Sĩ online').click()
  // The name is remembered, so this time one press is enough.
  await row(b, open).getByRole('button', { name: 'Vào' }).click()
  await expect(b.locator('.person', { hasText: guest })).toContainText('(bạn)')

  await button(a, 'Bắt đầu giải').click()
  // One of the three sits out, which can be the host.
  await expect(a.getByText(/Vòng 1 ?\/ ?\d/).first()).toBeVisible()
  const c = await lobby(browser)
  const running = c.locator('.rooms li', { hasText: await code(b) })
  await expect(running).toContainText('Đang chơi', { timeout: 15000 })
  await expect(running).toContainText('BO1')
  if (!live) {
    await c.setViewportSize({ width: 360, height: 740 })
    expect(await c.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    await c.setViewportSize({ width: 1440, height: 900 })
  }
  await expect(running.getByRole('button', { name: 'Vào', exact: true })).toHaveCount(0)
  await running.getByRole('button', { name: 'Xem', exact: true }).click()
  await expect(c.locator('.identity')).toContainText('Khán giả')
  await expect(button(c, 'Đầu hàng')).toHaveCount(0)
  await expect(button(c, 'Búa')).toHaveCount(0)
  for (const p of [a, b, c, secret]) await p.context().close()

  async function code(p: Page) {
    return p === b
      ? new URL(p.url()).hash.slice(1)
      : (await p.getByLabel('Liên kết mời').inputValue()).slice(-6)
  }
})

test('a room goes when its people do, bots or not', async ({ browser }) => {
  const [first, second] = [unique('An'), unique('Bình')]
  const a = await lobby(browser, first)
  const b = await lobby(browser, second)
  for (const p of [a, b]) {
    await button(p, 'Mở phòng').click()
    await expect(waiting(p)).toBeVisible({ timeout: 15000 })
    await button(p, 'Dễ').click()
    await expect(p.locator('.person')).toHaveCount(2)
  }
  const c = await lobby(browser, unique('Chi'))
  for (const host of [first, second]) await expect(row(c, host)).toBeVisible({ timeout: 15000 })
  // Leaving the lobby deletes the room at once, although a bot is still there.
  const gone = await code(a)
  await button(a, 'Rời phòng').click()
  await expect(button(a, 'Giải Thụy Sĩ online')).toBeVisible()
  await expect(async () => {
    await refresh(c)
    await expect(row(c, first)).toHaveCount(0, { timeout: 500 })
  }).toPass({ timeout: 10000 })
  await button(c, 'Vào phòng').click()
  const enter = async (room: string) => {
    await c.getByLabel('Mã phòng').fill(room)
    await button(c, 'Tham gia').click()
  }
  await enter(gone)
  await expect(c.getByRole('alert')).toContainText('Không tìm thấy phòng', { timeout: 15000 })
  // A reload keeps the seat.
  await b.reload()
  await expect(b.locator('.person')).toHaveCount(2, { timeout: 15000 })
  // A closed page leaves the list at once, and the room lasts a little longer.
  const kept = await code(b)
  const storage = await b.context().storageState()
  await b.context().close()
  await expect(async () => {
    await refresh(c)
    await expect(row(c, second)).toHaveCount(0, { timeout: 500 })
  }).toPass({ timeout: 10000 })
  await c.waitForTimeout(grace + 1500)
  const back = await browser.newContext({ storageState: storage })
  const d = await back.newPage()
  await d.goto('./#' + kept)
  await expect(d.getByRole('alert')).toContainText('Không tìm thấy phòng', { timeout: 15000 })
  for (const p of [a, c, d]) await p.context().close()
})
