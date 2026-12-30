import { test, expect } from '@playwright/test'
test('PvP keyboard', async ({ page }) => {
  await page.goto('./')
  await page.getByText('Hai người', { exact: true }).first().click()
  await page.getByText('Người 1', { exact: true }).click()
  await page.getByText('2D', { exact: true }).click()
  await page.getByText('Bắt đầu chơi').click()
  const cells = page.locator('.flat button')
  await cells.first().focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  for (const i of [15, 2, 16, 3, 17, 4, 18, 5]) {
    await cells.nth(i).click()
  }
  await expect(page.getByText('X thắng', { exact: true })).toBeVisible()
  await page.getByText('Hoàn tác').click()
  await expect(cells.nth(5)).toBeEmpty()
})
