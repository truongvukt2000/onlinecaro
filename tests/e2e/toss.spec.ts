import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const say = (p: Page) => p.locator('.say')
// The bot takes its hand from Math.random, so fix the next value just before a click.
async function against(page: Page, bot: 'Kéo' | 'Búa' | 'Bao', mine: string) {
  await page.evaluate((value) => {
    const random = Math.random
    Math.random = () => {
      Math.random = random
      return value
    }
  }, { Kéo: 0, Búa: 0.4, Bao: 0.8 }[bot])
  await button(page, mine).click()
}

test('the bot toss: a draw, then the winner opens', async ({ page }) => {
  await page.goto('./')
  await button(page, 'Bắt đầu chơi').click()
  await against(page, 'Búa', 'Búa')
  await expect(say(page)).toContainText('Cùng ra Búa, hòa!')
  await against(page, 'Kéo', 'Búa')
  await expect(say(page)).toHaveText('Búa thắng Kéo. Bạn cầm X, đi trước!')
  await expect(page.locator('.toss button')).toHaveCount(0)
  await expect(page.locator('h1')).toHaveText('Lượt X')
  await expect(page.locator('.players div.X')).toContainText('Bạn')
})
test('losing the toss lets the bot open', async ({ page }) => {
  await page.goto('./')
  await button(page, 'Bắt đầu chơi').click()
  await against(page, 'Bao', 'Búa')
  await expect(say(page)).toHaveText('Bao thắng Búa. Máy cầm X, đi trước!')
  await expect(page.locator('.players div.O')).toContainText('Bạn')
  await button(page, '2D').click()
  await expect(page.locator('.flat button').nth(112)).toHaveText('X')
  // Reloading and continuing keeps the side that the toss gave.
  await page.reload()
  await button(page, 'Tiếp tục ván').click()
  await expect(page.locator('.players div.O')).toContainText('Bạn')
})
test('two people on one device hide the first hand', async ({ page }) => {
  await page.goto('./')
  await button(page, 'Hai người').click()
  await button(page, 'Bắt đầu chơi').click()
  await expect(say(page)).toContainText('Người 1 chọn')
  await button(page, 'Kéo').click()
  await expect(page.locator('.duel')).not.toContainText('Kéo')
  await expect(button(page, 'Búa')).toHaveCount(0)
  await button(page, 'Người 2 đã sẵn sàng').click()
  await expect(page.locator('.duel')).not.toContainText('Kéo')
  await button(page, 'Búa').click()
  await expect(say(page)).toHaveText('Búa thắng Kéo. Người 2 cầm X, đi trước!')
  await expect(page.locator('.players div.X')).toContainText('Người 2')
  await expect(page.locator('.players div.O')).toContainText('Người 1')
  await expect(page.locator('h1')).toHaveText('Lượt X')
})
test('leaving the toss keeps the previous game', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await page.goto('./')
  await button(page, 'Hai người').click()
  await button(page, 'Người 1').click()
  await button(page, 'Bắt đầu chơi').click()
  await button(page, '2D').click()
  await page.locator('.flat button').nth(112).click()
  await button(page, 'Về menu').click()
  await button(page, 'Oẳn tù tì').click()
  await button(page, 'Bắt đầu chơi').click()
  await button(page, 'Búa').click()
  await button(page, 'Về menu').click()
  await button(page, 'Tiếp tục ván').click()
  await expect(page.locator('.flat button').nth(112)).toHaveText('X')
  await expect(page.locator('h1')).toHaveText('Lượt O')
})
test('the toss fits a phone', async ({ browser }) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  await page.goto('./')
  await button(page, 'Bắt đầu chơi').tap()
  await expect(button(page, 'Bao')).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.close()
})
