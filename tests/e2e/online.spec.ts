import { test, expect, type Page, type Browser } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const shot = (p: Page, name: string) =>
  p.screenshot({ path: 'docs/screenshots/online-' + name + '.png', fullPage: true })
async function create(browser: Browser, n: number) {
  const pages: Page[] = []
  const errors: string[] = []
  let link = ''
  for (const name of ['Minh', 'Linh', 'Tuấn', 'An'].slice(0, n)) {
    const p = await browser.newPage({
      hasTouch: pages.length === 1,
      isMobile: pages.length === 1,
      viewport: pages.length === 1 ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    })
    p.on('pageerror', (e) => errors.push(e.message))
    pages.push(p)
    await p.goto(link || './')
    if (!link) {
      await button(p, '2D').click()
      await button(p, 'Giải Thụy Sĩ online').click()
      await p.getByLabel('Hiện phòng trong danh sách').uncheck()
    }
    await p.getByLabel('Tên của bạn').fill(name)
    await button(p, link ? 'Tham gia' : 'Mở phòng').click()
    await expect(p.getByRole('heading', { name: 'Phòng chờ' })).toBeVisible({ timeout: 18000 })
    link = await p.getByLabel('Liên kết mời').inputValue()
    expect(link).toMatch(/#[A-Z2-9]{6}$/)
  }
  const host = pages[0]!
  await expect(host.locator('.person')).toHaveCount(n)
  if (n === 4) await shot(host, 'lobby')
  for (const p of pages.slice(1)) await expect(button(p, 'Bắt đầu giải')).toHaveCount(0)
  await button(host, 'Bắt đầu giải').click()
  for (const p of pages)
    await expect(p.locator('.series')).toContainText(n === 2 ? 'Chung kết · BO5' : 'Vòng 1/2 · BO3')
  return { pages, errors }
}
const names = ['Minh', 'Linh', 'Tuấn', 'An']
// Whoever joined earlier shows rock and the opponent scissors, so the earlier one opens.
async function toss(pages: Page[]) {
  for (const [i, p] of pages.entries()) {
    await expect(p.locator('.say')).toContainText('Chọn kéo, búa hoặc bao', { timeout: 18000 })
    const foe = names.indexOf(
      (await p.locator('figcaption').last().innerText()).split('\n')[0]!.trim(),
    )
    expect(foe).toBeGreaterThanOrEqual(0)
    await button(p, i < foe ? 'Búa' : 'Kéo').click()
  }
  for (const p of pages) await expect(p.locator('.say')).toContainText('Búa thắng Kéo')
  for (const p of pages) await expect(p.locator('.toss')).toHaveCount(0, { timeout: 6000 })
}
async function resign(p: Page) {
  p.once('dialog', (d) => d.accept())
  await button(p, 'Đầu hàng').click()
}
test('online BO5, reload, loser chooses sides, host reopens the same room', async ({ browser }) => {
  test.setTimeout(105000)
  const { pages, errors } = await create(browser, 2)
  const [a, b] = pages
  await expect(a.locator('.identity')).not.toContainText('cầm')
  // A draw, then a hand that stays hidden, also across a reload.
  for (const p of pages) await button(p, 'Bao').click()
  for (const p of pages) await expect(p.locator('.say')).toContainText('Cùng ra Bao, hòa!')
  await button(b, 'Kéo').click()
  await expect(b.locator('.say')).toContainText('Chờ Minh')
  await expect(a.locator('figure').last()).toContainText('Đã chọn')
  await expect(a.locator('.duel')).not.toContainText('Kéo')
  await b.reload()
  await expect(b.locator('.say')).toContainText('Chờ Minh', { timeout: 18000 })
  await button(a, 'Búa').click()
  await expect(a.locator('.say')).toHaveText('Búa thắng Kéo. Bạn cầm X, đi trước!')
  await expect(b.locator('.say')).toHaveText('Búa thắng Kéo. Minh cầm X, đi trước.')
  for (const p of pages) await expect(p.locator('.toss')).toHaveCount(0, { timeout: 6000 })
  await expect(a.locator('.identity')).toContainText('cầm X')
  const [x, o] = (await a.locator('.identity').innerText()).includes('cầm X') ? [a, b] : [b, a]
  const turn = (p: Page) => p.locator('h1')
  await expect(turn(x)).toContainText('Lượt bạn')
  await expect(turn(o)).toContainText('Lượt đối thủ')
  if (await o.locator('canvas').count()) await o.locator('canvas').tap()
  else {
    const cell = o.locator('.flat button').nth(5)
    await expect(cell).toBeDisabled()
    // Send the click even when aria-disabled, to check the handler rejects it.
    await cell.dispatchEvent('click', { detail: 1 })
  }
  await expect(o.locator('.eyebrow')).toContainText('0 NƯỚC')
  if (await x.locator('canvas').count()) await x.locator('canvas').tap()
  else await x.locator('.flat button').nth(112).click()
  if (await x.getByText('Đặt quân X').count()) await x.getByText('Đặt quân X').click()
  await expect(turn(o)).toContainText('Lượt bạn')
  await b.reload()
  await expect(b.locator('.series')).toContainText('Chung kết · BO5', { timeout: 18000 })
  await expect(turn(o)).toContainText('Lượt bạn')
  for (const p of pages) {
    await button(p, '2D').click()
    await expect(p.locator('.flat button').nth(112)).toHaveText('X')
    await expect(button(p, 'Hoàn tác')).toHaveCount(0)
  }
  for (const [j, i] of [0, 113, 1, 114, 2, 115, 3, 116].entries()) {
    const p = j % 2 ? x : o,
      side = j % 2 ? 'X' : 'O'
    await expect(turn(p)).toContainText('Lượt bạn')
    await p.locator('.flat button').nth(i).click()
    if (await p.getByText('Đặt quân ' + side).count()) await p.getByText('Đặt quân ' + side).click()
  }
  await expect(button(o, 'Đi trước')).toBeVisible()
  await expect(button(x, 'Đi trước')).toHaveCount(0)
  await expect(button(x, 'Kết quả giải')).toHaveCount(0)
  await expect(x.locator('.flat .win')).toHaveCount(5)
  await expect(o.locator('.choice')).toContainText('Bạn chọn lượt cho ván 2')
  await expect(button(o, 'Đi trước')).toBeInViewport({ ratio: 1 })
  await expect(button(o, 'Đi sau')).toBeInViewport({ ratio: 1 })
  expect(await o.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await shot(o, 'choose')
  await o.setViewportSize({ width: 360, height: 640 })
  await o.reload()
  await expect(button(o, 'Đi sau')).toBeInViewport({ ratio: 1 })
  await button(o, 'Đi trước').click()
  await o.setViewportSize({ width: 390, height: 844 })
  await expect(o.locator('.series')).toContainText('Ván 2')
  await expect(turn(o)).toContainText('Lượt bạn')
  await expect(o.locator('.identity')).toContainText('cầm X')
  await expect(o.locator('.toss')).toHaveCount(0)
  await expect(x.locator('.flat button').nth(112)).toHaveText('')
  await resign(o)
  await button(o, 'Đi sau').click()
  await expect(o.locator('.series')).toContainText('Ván 3')
  await expect(turn(x)).toContainText('Lượt bạn')
  await resign(o)
  const link = x.url()
  for (const p of pages) {
    await button(p, 'Kết quả giải').click()
    await expect(p.locator('.champ')).toContainText('Minh')
    await expect(p.locator('tbody tr').first().locator('td').last()).toHaveText('3')
  }
  await expect(button(b, 'Bắt đầu lại')).toHaveCount(0)
  await button(a, 'Bắt đầu lại').click()
  for (const p of pages) {
    await expect(p.locator('h1')).toHaveText('Phòng chờ')
    await expect(p.locator('.person')).toHaveCount(2)
    await expect(p.getByLabel('Liên kết mời')).toHaveValue(link)
  }
  await button(a, 'Bắt đầu giải').click()
  await toss(pages)
  await expect(a.locator('.score strong')).toHaveText(['0', '0'])
  await a.locator('.flat button').nth(100).click()
  await expect(turn(b)).toContainText('Lượt bạn')
  b.once('dialog', (d) => d.accept())
  await b.locator('.brand').click()
  await expect(b.locator('h1')).toHaveText('Thiết lập ván')
  await b.getByRole('button', { name: /Vào lại phòng/ }).click()
  await expect(turn(b)).toContainText('Lượt bạn')
  await expect(b.locator('.eyebrow')).toContainText('1 NƯỚC')
  for (const p of pages) await p.close()
  expect(errors).toEqual([])
})
test('four simultaneous players, live spectator, two BO3 rounds and a BO5 upset', async ({
  browser,
}) => {
  test.setTimeout(125000)
  const { pages, errors } = await create(browser, 4)
  const viewer = await browser.newPage()
  viewer.on('pageerror', (e) => errors.push(e.message))
  await viewer.goto(pages[0].url().replace('#', '#watch/'))
  await expect(viewer.locator('.identity')).toContainText('Khán giả')
  await expect(button(viewer, 'Kéo')).toHaveCount(0)
  await expect(button(viewer, 'Đầu hàng')).toHaveCount(0)
  await viewer.getByLabel('Chọn bàn để xem').selectOption('1')
  await expect(viewer.getByLabel('Chọn bàn để xem')).toHaveValue('1')
  const firstPair = await viewer.locator('figcaption').allInnerTexts()
  await viewer.getByLabel('Chọn bàn để xem').selectOption('0')
  expect(await viewer.locator('figcaption').allInnerTexts()).not.toEqual(firstPair)
  await shot(pages[1], 'toss')
  await toss(pages)
  await shot(pages[1], 'mobile')
  await shot(pages[2], 'match')
  await button(viewer, '2D').click()
  const watcherX = names.indexOf(
    (await viewer.locator('.players .X span').first().innerText()).replace(/^X\s*/, '').trim(),
  )
  const opener = pages[watcherX]!
  await button(opener, '2D').click()
  await opener.locator('.flat button').nth(112).click()
  if (await button(opener, 'Đặt quân X').count()) await button(opener, 'Đặt quân X').click()
  await expect(viewer.locator('.flat button').nth(112)).toHaveText('X')
  await expect(viewer.locator('.flat button').nth(111)).toBeDisabled()
  await viewer.locator('.flat button').nth(111).dispatchEvent('click', { detail: 1 })
  await expect(viewer.locator('.flat button').nth(111)).toHaveText('')
  await shot(viewer, 'spectator')
  await viewer.getByLabel('Chọn bàn để xem').selectOption('1')
  await expect(viewer.locator('.flat button').nth(112)).toHaveText('')
  await viewer.getByLabel('Chọn bàn để xem').selectOption('0')
  await expect(viewer.locator('.flat button').nth(112)).toHaveText('X')
  for (let i = 1; i <= 2; i++) {
    if (i === 2) await toss(pages)
    for (const p of pages) {
      await expect(p.locator('.series')).toContainText('Vòng ' + i + '/2', { timeout: 18000 })
      if ((await p.locator('.identity').innerText()).includes('cầm O')) {
        await resign(p)
        await button(p, 'Đi sau').click()
        await expect(p.locator('.series')).toContainText('Ván 2')
        await resign(p)
      }
    }
    if (i === 1) {
      await button(pages[0], 'Xếp hạng').click()
      await expect(pages[0].locator('tbody tr')).toHaveCount(4)
    }
  }
  await expect(viewer.locator('.series')).toContainText('Chung kết · BO5', { timeout: 19000 })
  const finalists: Page[] = []
  for (const p of pages) {
    await expect(p.locator('.series')).toContainText('Chung kết · BO5')
    if (await button(p, 'Búa').count()) finalists.push(p)
    else await expect(p.locator('.identity')).toContainText('Khán giả')
  }
  expect(finalists).toHaveLength(2)
  expect(finalists[0]).toBe(pages[0])
  const [leader, challenger] = finalists
  const champ = names[pages.indexOf(challenger)]!
  await button(leader, 'Kéo').click()
  await expect(viewer.locator('.duel')).not.toContainText('Kéo')
  await button(challenger, 'Búa').click()
  await expect(leader.locator('.toss')).toHaveCount(0, { timeout: 7000 })
  for (let i = 1; i <= 3; i++) {
    await resign(leader)
    if (i < 3) await button(leader, i === 1 ? 'Đi trước' : 'Đi sau').click()
  }
  for (const p of [...pages, viewer]) {
    await button(p, 'Kết quả giải').click()
    await expect(p.locator('.champ')).toContainText(champ)
    await expect(p.locator('tbody tr').first()).toContainText(champ)
    await expect(p.locator('tbody tr').nth(1).locator('td').last()).toHaveText('2')
  }
  await shot(pages[0], 'results')
  await button(pages[0], 'Bắt đầu lại').click()
  await expect(viewer.locator('.person')).toHaveCount(4)
  await expect(viewer.locator('.league-head')).toContainText('1 khán giả')
  await expect(button(viewer, 'Bắt đầu giải')).toHaveCount(0)
  await viewer.locator('.brand').click()
  await expect(viewer.locator('h1')).toHaveText('Thiết lập ván')
  await viewer.close()
  for (const p of pages) await p.close()
  expect(errors).toEqual([])
})
