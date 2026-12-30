import { test, expect } from '@playwright/test'
import { filled } from '../fixture'

for (const [width, height] of [
  [1440, 900],
  [390, 844],
])
  test('camera ' + width, async ({ browser }) => {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width === 390,
      isMobile: width === 390,
    })
    await page.addInitScript(
      (history) => {
        localStorage.caro3d = JSON.stringify({
          version: 1,
          config: { level: 'medium', human: 'X', mode: 'local', rule: 'five' },
          history,
        })
      },
      filled().slice(0, 160),
    )
    await page.goto('./')
    await page.getByText('Tiếp tục ván').click()
    await page.getByText('Nghiêng').click()
    await page.waitForTimeout(500)
    const stats = await page.locator('canvas').evaluate(async (el) => {
      const canvas = el as HTMLCanvasElement
      const gl = canvas.getContext('webgl2')!
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const device = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
      let frames = 0
      const clear = gl.clear.bind(gl)
      gl.clear = (bits) => {
        frames++
        clear(bits)
      }
      const box = canvas.getBoundingClientRect()
      const event = (type: string, x: number) =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 1,
            isPrimary: true,
            pointerType: 'mouse',
            buttons: 1,
            button: 0,
            clientX: box.x + box.width / 2 + x,
            clientY: box.y + box.height / 2,
          }),
        )
      // Use real mouse capture where possible, or simulate capture for synthetic pointer events.
      canvas.setPointerCapture = () => {}
      canvas.releasePointerCapture = () => {}
      event('pointerdown', 0)
      const start = performance.now()
      while (performance.now() - start < 3500) {
        await new Promise(requestAnimationFrame)
        event('pointermove', 95 * Math.sin((performance.now() - start) / 430))
      }
      event('pointerup', 0)
      const ms = performance.now() - start
      return {
        device,
        ms,
        frames,
        fps: (frames * 1000) / ms,
        canvas: [canvas.width, canvas.height],
      }
    })
    console.log(browser.version(), width, stats)
    expect(stats.frames).toBeGreaterThan(3)
    await page.close()
  })
