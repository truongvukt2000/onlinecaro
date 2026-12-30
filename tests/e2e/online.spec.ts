import { test, expect, type Page, type Browser } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const shot = (p: Page, name: string) =>
  p.screenshot({ path: 'docs/screenshots/online-' + name + '.png', fullPage: true })
async function create(browser: Browser, n: number, preset?: 'BO1' | 'BO3') {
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
      await expect(p.getByRole('radio', { name: 'Mặc định' })).toBeChecked()
      if (preset) await p.getByRole('radio', { name: preset }).check()
    }
    await p.getByLabel('Tên của bạn').fill(name)
    await button(p, link ? 'Tham gia' : 'Mở phòng').click()
    await expect(p.getByRole('heading', { name: 'Phòng chờ' })).toBeVisible({ timeout: 18000 })
    link = await p.getByLabel('Liên kết mời').inputValue()
    expect(link).toMatch(/#[A-Z2-9]{6}$/)
  }
  const host = pages[0]!
  await expect(host.locator('.person')).toHaveCount(n)
  if (n === 4 && !preset) await shot(host, 'lobby')
  if (preset && n > 2) await host.getByLabel('Số vòng').selectOption('1')
  for (const p of pages.slice(1)) {
    await expect(button(p, 'Bắt đầu giải')).toHaveCount(0)
    await expect(p.getByRole('radio')).toHaveCount(0)
    if (preset) await expect(p.locator('.format')).toContainText(preset)
  }
  await button(host, 'Bắt đầu giải').click()
  for (const p of pages)
    await expect(p.locator('.series')).toContainText(
      n === 2
        ? 'Chung kết · ' + (preset ?? 'BO5')
        : preset
          ? 'Vòng 1/1 · ' + preset
          : 'Vòng 1/2 · BO3',
    )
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

test('direct BO1 win, keep the room, switch to BO3 and restore the standard format', async ({
  browser,
}) => {
  test.setTimeout(95000)
  const { pages, errors } = await create(browser, 2, 'BO1')
  const [host, guest] = pages
  const invite = host.url()
  await toss(pages)
  for (const p of pages) {
    await button(p, '2D').click()
    await expect(p.locator('.competitor').first().locator('.pips i')).toHaveCount(1)
  }
  for (const [ply, cell] of [110, 95, 111, 96, 112, 97, 113, 98, 114].entries()) {
    const p = pages[ply % 2]
    await expect(p.locator('h1')).toContainText('Lượt bạn')
    await p.locator('.flat button').nth(cell).click()
    const put = button(p, ply % 2 ? 'Đặt quân O' : 'Đặt quân X')
    if (await put.count()) await put.click()
  }
  await expect(guest.locator('.flat .win')).toHaveCount(5)
  await expect(guest.locator('.choice')).toHaveCount(0)
  await guest.screenshot({
    path: 'docs/screenshots/online-bo1-win.png',
    fullPage: true,
    animations: 'disabled',
  })
  for (const p of pages) {
    await button(p, 'Kết quả giải').click()
    await expect(p.locator('.champ')).toContainText('Minh')
    await expect(p.getByLabel('Lịch đấu').locator('option')).toHaveText(['Chung kết BO1'])
    await expect(p.locator('tbody tr').first().locator('td').last()).toHaveText('1')
  }
  await button(host, 'Bắt đầu lại').click()
  await expect(host.getByRole('radio', { name: 'BO1' })).toBeChecked()
  await expect(guest.locator('.format')).toHaveText('Vào thẳng chung kết BO1')
  const viewer = await browser.newPage()
  await viewer.goto(invite.replace('#', '#watch/'))
  await expect(viewer.locator('.format')).toContainText('BO1')
  await expect(viewer.getByRole('radio')).toHaveCount(0)
  await host.setViewportSize({ width: 360, height: 740 })
  await host.getByRole('radio', { name: 'BO3' }).check()
  for (const p of [...pages, viewer])
    await expect(p.locator('.format')).toHaveText('Vào thẳng chung kết BO3')
  await host.reload()
  await expect(host.getByRole('radio', { name: 'BO3' })).toBeChecked({ timeout: 16000 })
  await expect(host.getByLabel('Liên kết mời')).toHaveValue(invite)
  expect(await host.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await shot(host, 'format-duel')
  await button(host, 'Bắt đầu giải').click()
  for (const p of [...pages, viewer])
    await expect(p.locator('.series')).toContainText('Chung kết · BO3')
  await toss(pages)
  await resign(guest)
  await button(guest, 'Đi trước').click()
  await expect(guest.locator('.series')).toContainText('Ván 2')
  await resign(guest)
  await button(host, 'Kết quả giải').click()
  await expect(host.locator('tbody tr').first().locator('td').last()).toHaveText('2')
  await button(host, 'Bắt đầu lại').click()
  await expect(host.getByRole('radio', { name: 'BO3' })).toBeChecked()
  await host.getByRole('radio', { name: 'Mặc định' }).check()
  await expect(viewer.locator('.format')).toHaveText('Vào thẳng chung kết BO5')
  await button(host, 'Bắt đầu giải').click()
  await expect(guest.locator('.series')).toContainText('Chung kết · BO5')
  for (const p of [...pages, viewer]) await p.close()
  expect(errors).toEqual([])
})

for (const preset of ['BO1', 'BO3'] as const) {
  test(preset + ' in Swiss, schedule, countdown and top-two final', async ({ browser }) => {
    test.setTimeout(95000)
    const { pages, errors } = await create(browser, 4, preset)
    await toss(pages)
    const lose = async (p: Page) => {
      await resign(p)
      if (preset === 'BO3') {
        await button(p, 'Đi sau').click()
        await expect(p.locator('.series')).toContainText('Ván 2')
        await resign(p)
      }
    }
    for (const p of pages)
      if ((await p.locator('.identity').innerText()).includes('cầm O')) await lose(p)
    const host = pages[0]
    await expect(host.getByText('Chung kết ' + preset + ' sau', { exact: false })).toBeVisible()
    await button(host, 'Xếp hạng').click()
    await expect(host.getByLabel('Lịch đấu').locator('option')).toHaveText(['Vòng 1 · ' + preset])
    await expect(host.locator('.league-grid')).toContainText('Chung kết ' + preset + ' sau')
    const finalists: Page[] = []
    for (const p of pages) {
      await expect(p.locator('.series')).toContainText('Chung kết · ' + preset, { timeout: 19000 })
      if (await button(p, 'Búa').count()) finalists.push(p)
    }
    expect(finalists).toHaveLength(2)
    await button(finalists[0], 'Búa').click()
    await button(finalists[1], 'Kéo').click()
    await expect(finalists[0].locator('.toss')).toHaveCount(0, { timeout: 6500 })
    await lose(finalists[1])
    await button(host, 'Kết quả giải').click()
    await expect(host.locator('.champ')).toContainText(names[pages.indexOf(finalists[0])])
    await expect(host.getByLabel('Lịch đấu').locator('option')).toHaveText([
      'Vòng 1 · ' + preset,
      'Chung kết ' + preset,
    ])
    if (preset === 'BO3') await shot(host, 'bo3-finals')
    for (const p of pages) await p.close()
    expect(errors).toEqual([])
  })
}

test('bye and finished players watch the other BO3 and take their own seats next round', async ({
  browser,
}) => {
  test.setTimeout(95000)
  const people = ['Minh', 'Linh', 'Tuấn', 'An', 'Hà']
  const pages: Page[] = []
  const errors: string[] = []
  let code = ''
  try {
    for (const name of people) {
      const p = await browser.newPage()
      p.on('pageerror', (err) => errors.push(err.message))
      pages.push(p)
      await p.goto('./')
      await button(p, '2D').click()
      await button(p, 'Giải Thụy Sĩ online').click()
      await p.getByLabel('Tên của bạn').fill(name)
      if (!code) {
        await p.getByLabel('Hiện phòng trong danh sách').uncheck()
        await button(p, 'Mở phòng').click()
        code = (await p.getByLabel('Liên kết mời').inputValue()).slice(-6)
      } else {
        await button(p, 'Vào phòng').click()
        await p.getByLabel('Mã phòng').fill(code)
        await button(p, 'Tham gia').click()
      }
      await expect(p.locator('h1')).toHaveText('Phòng chờ', { timeout: 15000 })
    }
    const host = pages[0]!
    await expect(host.locator('.person')).toHaveCount(5)
    await host.getByLabel('Số vòng').selectOption('2')
    await button(host, 'Bắt đầu giải').click()
    const playing: Page[] = []
    const idle: Page[] = []
    for (const p of pages) {
      await expect(p.locator('.series, .rest')).toHaveCount(1)
      if (await p.locator('.rest').count()) idle.push(p)
      else playing.push(p)
    }
    expect(idle).toHaveLength(1)
    const bye = idle[0]!
    await expect(bye.locator('.rest')).toContainText('1 điểm')
    await expect(bye.locator('tbody tr.mine td').last()).toHaveText('1')
    await expect(bye.getByRole('button', { name: /Xem bàn/ })).toHaveCount(2)
    await shot(bye, 'bye')
    await bye.setViewportSize({ width: 390, height: 844 })
    await expect(button(bye, 'Xem trận khác')).toBeInViewport()
    await button(bye, 'Xem trận khác').click()
    await expect(bye.locator('.watch-note')).toContainText('nghỉ vòng này')
    await expect(button(bye, 'Búa')).toHaveCount(0)
    await expect(button(bye, 'Đầu hàng')).toHaveCount(0)
    const table = bye.getByLabel('Chọn bàn để xem')
    await table.selectOption('1')
    const atTable = async (i: number) => {
      const caption = await bye.locator('figcaption').nth(i).innerText()
      return pages[people.indexOf(caption.split('\n')[0]!.trim())]!
    }
    const liveX = await atTable(0),
      liveO = await atTable(1)
    const [winner, loser] = playing.filter((p) => p !== liveX && p !== liveO)
    await button(liveX, 'Búa').click()
    await expect(liveO.locator('.duel')).toContainText('Đã chọn')
    await expect(bye.locator('.duel')).not.toContainText('Búa')
    await button(liveO, 'Kéo').click()
    await button(winner, 'Búa').click()
    await button(loser, 'Kéo').click()
    await expect(bye.locator('.flat')).toBeVisible({ timeout: 7500 })
    await liveX.locator('.flat button').nth(112).click()
    await expect(bye.locator('.flat button').nth(112)).toHaveText('X')
    await expect(button(liveO, 'Xem trận khác')).toHaveCount(0)
    await button(liveO, 'Xếp hạng').click()
    await expect(liveO.locator('.watch')).toHaveCount(0)
    await liveO.getByRole('button', { name: /Trở lại bàn/ }).click()
    await resign(loser)
    await expect(button(loser, 'Đi sau')).toBeVisible()
    await expect(button(loser, 'Xem trận khác')).toHaveCount(0)
    await button(loser, 'Đi sau').click()
    for (const [i, cell] of [110, 95, 111, 96, 112, 97, 113, 98, 114].entries()) {
      const p = i % 2 ? loser : winner
      await p.locator('.flat button').nth(cell).click()
    }
    await expect(winner.locator('.flat .win')).toHaveCount(5)
    for (const p of [winner, loser]) {
      await expect(button(p, 'Xem trận khác')).toBeVisible()
      if (p === winner) await shot(p, 'watch-next')
      await button(p, 'Xem trận khác').click()
      await expect(p.locator('.watch-note')).toContainText('đã đấu xong')
      await expect(p.locator('.flat button').nth(112)).toHaveText('X')
      await expect(p.locator('.flat button').nth(113)).toBeDisabled()
      await expect(button(p, 'Đầu hàng')).toHaveCount(0)
      await expect(p).toHaveURL(new RegExp('#' + code + '$'))
    }
    await button(winner, 'Về bàn của tôi').click()
    await expect(winner.locator('h1')).toContainText('Bạn thắng trận')
    await button(winner, 'Xem trận khác').click()
    await liveO.locator('.flat button').nth(113).click()
    for (const p of [bye, winner, loser])
      await expect(p.locator('.flat button').nth(113)).toHaveText('O')
    for (const [i, cell] of [96, 128, 110, 111, 142, 127, 80, 64, 95, 125].entries()) {
      const p = i % 2 ? liveO : liveX
      await p.locator('.flat button').nth(cell).click()
    }
    for (const p of [bye, winner, loser]) {
      await expect(p.locator('.flat button').nth(125)).toHaveText('O')
      await expect(p.locator('.flat button[aria-disabled="true"]')).toHaveCount(225)
    }
    await shot(bye, 'watch-bye')
    await shot(winner, 'watch-player')
    await resign(liveO)
    await expect(button(bye, 'Đi sau')).toHaveCount(0)
    await expect(button(winner, 'Đi trước')).toHaveCount(0)
    await button(liveO, 'Đi trước').click()
    await expect(bye.locator('.series')).toContainText('Ván 2')
    await resign(liveO)
    await expect(bye.locator('.series')).toContainText('Vòng 2/2', { timeout: 20000 })
    await expect(button(bye, 'Búa')).toBeVisible()
    const next = await Promise.all(
      pages.map(async (p) => {
        await expect(p.locator('.series, .league-head').first()).toContainText(/Vòng 2 ?\/ ?2/)
        await expect(p.locator('.watch-note')).toHaveCount(0)
        return await button(p, 'Búa').isVisible()
      }),
    )
    expect(next.filter(Boolean)).toHaveLength(4)
    expect(next[pages.indexOf(winner)] || next[pages.indexOf(loser)]).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await Promise.all(pages.map((p) => p.context().close()))
  }
})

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
    else await expect(p.locator('.identity')).toContainText('Đang xem')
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
