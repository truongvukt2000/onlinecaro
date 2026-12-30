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
  for (const p of pages) await expect(p.locator('.identity')).toContainText('Vòng 1/')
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
test('online duel, reload and win', async ({ browser }) => {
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
  await expect(b.locator('.identity')).toContainText('Vòng 1/', { timeout: 18000 })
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
  await expect(button(x, 'Kết quả giải')).toBeVisible()
  await expect(button(o, 'Kết quả giải')).toBeVisible()
  await expect(x.locator('.flat .win')).toHaveCount(5)
  for (const p of pages) await p.close()
  expect(errors).toEqual([])
})
test('four simultaneous sessions, two Swiss rounds', async ({ browser }) => {
  const { pages, errors } = await create(browser, 4)
  await shot(pages[1], 'toss')
  await toss(pages)
  await shot(pages[1], 'mobile')
  await shot(pages[2], 'match')
  for (let i = 1; i <= 2; i++) {
    if (i === 2) await toss(pages)
    for (const p of pages) {
      await expect(p.locator('.identity')).toContainText('Vòng ' + i + '/2', { timeout: 18000 })
      if ((await p.locator('.identity').innerText()).includes('cầm O')) {
        p.once('dialog', (d) => d.accept())
        await button(p, 'Đầu hàng').click()
      }
    }
    if (i === 1) {
      await button(pages[0], 'Xếp hạng').click()
      await expect(pages[0].locator('tbody tr')).toHaveCount(4)
    }
  }
  for (const p of pages) {
    await button(p, 'Kết quả giải').click()
    await expect(p.locator('.champ')).toContainText('Vô địch')
    await expect(p.locator('tbody tr').first().locator('td').last()).toHaveText('2')
  }
  await shot(pages[0], 'results')
  for (const p of pages) await p.close()
  expect(errors).toEqual([])
})
