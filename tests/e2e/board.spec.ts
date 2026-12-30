import { test, expect, type Page } from '@playwright/test'
const shot = (page: Page, name: string) =>
  page.screenshot({ path: 'docs/screenshots/' + name + '.png', fullPage: true })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
for (const top of [true, false])
  test('WebGL ' + (top ? 'top' : 'angle'), async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto('./')
    await button(page, 'Hai người').click()
    await button(page, 'Người 1').click()
    await button(page, top ? 'Trên cao' : 'Nghiêng').click()
    await button(page, 'Bắt đầu chơi').click()
    await page.setViewportSize({ width: 1240, height: 810 })
    const canvas = page.locator('canvas')
    await expect(canvas).toBeVisible()
    await page.waitForTimeout(350)
    const b = (await canvas.boundingBox())!
    const ids = [0, 14, 210, 224, 112, 119, 7, 105, 217]
    for (const i of ids) {
      const x = (i % 15) - 7,
        z = Math.floor(i / 15) - 7
      const r = Math.hypot(9, 14)
      const u = top ? x : (14 * x - 9 * z) / r
      const v = top ? z : (((9 * x + 14 * z) / r) * 19) / Math.hypot(19, r)
      const scale = b.width / (top ? 16.3 : 22.9)
      await page.mouse.click(b.x + b.width / 2 + scale * u, b.y + b.height / 2 + scale * v)
    }
    await page.waitForTimeout(350)
    await shot(page, top ? 'top' : 'angle')
    await page.mouse.move(b.x + 210, b.y + 220)
    await page.mouse.down()
    await page.mouse.move(b.x + 350, b.y + 320, { steps: 6 })
    await page.mouse.up()
    await button(page, 'Khôi phục camera').click()
    if (top)
      await canvas.evaluate((el) =>
        (el as HTMLCanvasElement)
          .getContext('webgl2')!
          .getExtension('WEBGL_lose_context')!
          .loseContext(),
      )
    else await button(page, '2D').click()
    const cells = page.locator('.flat button')
    await expect(page.locator('.flat span')).toHaveCount(ids.length)
    for (const [n, i] of ids.entries()) await expect(cells.nth(i)).toHaveText(n % 2 ? 'O' : 'X')
    expect(errors).toEqual([])
  })
test('touch', async ({ browser }) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  await page.goto('./')
  await page.waitForTimeout(300)
  await shot(page, 'menu-mobile')
  await button(page, 'Hai người').tap()
  await button(page, 'Người 1').tap()
  await button(page, 'Bắt đầu chơi').tap()
  const put = page.getByRole('button', { name: /Đặt quân/ })
  await expect(put).toBeDisabled()
  const c = page.locator('canvas')
  await button(page, 'Phóng to').tap()
  await c.tap({ position: { x: 120, y: 180 } })
  await expect(put).toBeEnabled()
  await button(page, 'Thu nhỏ').tap()
  await c.tap({ position: { x: 120, y: 180 } })
  await c.tap({ position: { x: 195, y: 195 } })
  await put.tap()
  await expect(put).toBeDisabled()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await shot(page, 'mobile')
  await button(page, '2D').tap()
  await expect(page.locator('.flat button').nth(112)).toHaveText('X')
  await page.locator('.flat button').nth(113).tap()
  await expect(put).toBeEnabled()
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.caro3d).history.length))
    .toBe(1)
  await put.tap()
  await expect(put).toBeDisabled()
  await expect(page.locator('.flat button').nth(113)).toHaveText('O')
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.caro3d).history.length))
    .toBe(2)
  await page.close()
})
