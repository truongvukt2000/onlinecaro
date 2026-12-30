import { test, expect } from '@playwright/test'

test('context loss during bot turn keeps the request', async ({ page }) => {
  const workers: string[] = []
  page.on('worker', (worker) => workers.push(worker.url()))
  await page.goto('./')
  await page.getByText('Khó', { exact: true }).click()
  await page.getByRole('button', { name: 'X', exact: true }).click()
  await page.getByText('Bắt đầu chơi').click()
  const canvas = page.locator('canvas')
  await canvas.click()
  await expect(page.locator('h1')).toContainText('suy nghĩ')
  await canvas.evaluate((el) =>
    (el as HTMLCanvasElement)
      .getContext('webgl2')!
      .getExtension('WEBGL_lose_context')!
      .loseContext(),
  )
  await expect(page.locator('.flat span')).toHaveCount(2)
  await expect(page.locator('.flat button').nth(112)).toHaveText('X')
  expect(workers).toHaveLength(1)
  await expect(page.getByText(/dự phòng/)).toHaveCount(0)
})
test('full 3D local match and replay', async ({ page }) => {
  await page.goto('./')
  await page.getByText('Hai người').click()
  await page.getByText('Người 1', { exact: true }).click()
  await page.getByText('Trên cao').click()
  await page.getByText('Bắt đầu chơi').click()
  const canvas = page.locator('canvas')
  const b = (await canvas.boundingBox())!
  for (const i of [110, 95, 111, 96, 112, 97, 113, 98, 114]) {
    await canvas.click({
      position: {
        x: b.width * (0.5 + ((i % 15) - 7) / 16.3),
        y: b.height * (0.5 + (((i / 15) | 0) - 7) / 16.3),
      },
    })
  }
  await expect(page.locator('h1')).toHaveText('X thắng')
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'docs/screenshots/win.png' })
  await page.getByText('Chơi lại').click()
  await expect(page.locator('h1')).toHaveText('Lượt X')
  await expect(page.getByText('Hoàn tác')).toBeDisabled()
})
