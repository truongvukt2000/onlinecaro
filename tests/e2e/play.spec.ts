import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const snapshot = (page: Page, name: string) =>
  page.screenshot({ path: 'docs/screenshots/' + name + '.png', fullPage: true })
const count = (p: Page) => p.evaluate(() => JSON.parse(localStorage.caro3d).history.length)
test('start, audio, help, camera fallback and storage', async ({ page }) => {
  await page.goto('/')
  await page.waitForTimeout(500)
  await snapshot(page, 'menu')
  await button(page, 'Tắt âm thanh').click()
  await button(page, 'Bật âm thanh').click()
  await button(page, 'Hướng dẫn').click()
  await button(page, 'Đóng').click()
  await button(page, 'Cài đặt').click()
  await button(page, 'Chuyển sang 2D').click()
  await button(page, 'Đóng').click()
  await button(page, 'Nghiêng').click()
  await expect(page.locator('canvas')).toBeVisible()
  await page.evaluate(() => (localStorage.caro3d = 'broken'))
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('hỏng')
  await expect(page.locator('.flat')).toBeVisible()
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error('quota')
    }
  })
  await button(page, 'Hai người').click()
  await button(page, 'Bắt đầu chơi').click()
  await button(page, 'Bốc quân X').click()
  await page.locator('.flat button').first().click()
  await expect(page.getByRole('alert')).toContainText('Không thể lưu')
  await expect(page.locator('.flat span')).toHaveText('X')
})
test('complete bot game and continue after terminal', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/')
  await button(page, '2D').click()
  await button(page, 'Dễ').click()
  await button(page, 'Tự do').click()
  await button(page, 'Bắt đầu chơi').click()
  const heading = page.locator('h1')
  const cells = page.locator('.flat button')
  for (let k = 0; k < 113; k++) {
    await expect(heading).not.toContainText('suy nghĩ')
    if (await button(page, 'Chơi lại').count()) break
    const i = await cells.evaluateAll((els) => els.findIndex((el) => !el.textContent))
    await button(page, 'Bốc quân X').click()
    await cells.nth(i).click()
  }
  await expect(button(page, 'Chơi lại')).toBeVisible()
  await expect(page.getByText(/dự phòng/)).toHaveCount(0)
  const result = await heading.innerText()
  const n = await count(page)
  await page.reload()
  await button(page, 'Tiếp tục ván').click()
  await expect(heading).toHaveText(result)
  expect(await count(page)).toBe(n)
  await page.waitForTimeout(400)
  await snapshot(page, 'result')
  await button(page, 'Hoàn tác').click()
  await expect(heading).toHaveText('Lượt X')
  expect(errors).toEqual([])
})
test('O opening and worker latency, cancel and restore', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  const durations: number[] = []
  page.on('console', (m) => {
    if (m.text().startsWith('latency=')) durations.push(Number(m.text().slice(8)))
  })
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data) {
      const t = performance.now()
      this.addEventListener('message', () => console.log('latency=' + (performance.now() - t)), {
        once: true,
      })
      send.call(this, data, {})
    }
  })
  await page.goto('/')
  await button(page, '2D').click()
  await button(page, 'Cài đặt').click()
  await button(page, 'Đánh nhanh đang tắt').click()
  await button(page, 'Đóng').click()
  await button(page, 'O').click()
  await button(page, 'Bắt đầu chơi').click()
  const cells = page.locator('.flat button')
  await expect(cells.nth(112)).toHaveText('X')
  await expect(button(page, 'Hoàn tác')).toBeDisabled()
  await button(page, 'Về menu').click()
  await button(page, 'X').click()
  for (const name of ['Dễ', 'Vừa', 'Khó']) {
    await button(page, name).click()
    await button(page, 'Bắt đầu chơi').click()
    await cells.nth(112).click()
    await expect.poll(() => count(page)).toBe(2)
    await expect(page.getByText(/dự phòng/)).toHaveCount(0)
    await button(page, 'Về menu').click()
  }
  console.log('O opening, easy, medium, hard ms', durations)
  expect(durations).toHaveLength(4)
  await button(page, 'Bắt đầu chơi').click()
  await cells.nth(112).click()
  await button(page, 'Hoàn tác').click()
  expect(await count(page)).toBe(0)
  await cells.nth(112).click()
  await button(page, 'Ván mới').click()
  expect(await count(page)).toBe(0)
  await cells.nth(112).click()
  await page.reload()
  await button(page, 'Tiếp tục ván').click()
  await expect.poll(() => count(page)).toBe(2)
  await page.waitForTimeout(250)
  expect(durations).toHaveLength(5)
  await expect(page.locator('h1')).toHaveText('Lượt X')
})
