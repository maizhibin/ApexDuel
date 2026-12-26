import { expect, type Page, test } from '@playwright/test'

// Sample broad areas in the two actual panes. This checks the sky and track
// without tying the test to an exact sun pixel or a particular GPU.
async function warmth(page: Page) {
  const frame = await page.locator('#track').screenshot()
  return page.evaluate(
    async (png) => {
      const image = new Image()
      image.src = png
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 128
      canvas.height = 80
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Cannot read the rendered panes')
      ctx.drawImage(image, 0, 0, 128, 80)
      return [0, 64].map((x) => {
        const { data } = ctx.getImageData(x, 0, 64, 40)
        let total = 0
        for (let i = 0; i < data.length; i += 4) total += data[i] - data[i + 2]
        return total / (64 * 40)
      })
    },
    `data:image/png;base64,${frame.toString('base64')}`,
  )
}

test('dusk warms both panes and activates independent automatic headlights', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.goto('/')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
  const daylight = await warmth(page)
  await page.click('#setup')
  await page.locator('#time-field').getByText('黄昏').click()
  await page.click('#options .action')
  await expect(page.locator('#setup')).toHaveAccessibleName(/晴天 · 黄昏/)
  await expect(page.locator('.light-toggle[aria-pressed=true]')).toHaveCount(2)
  const evening = await warmth(page)
  for (const i of [0, 1]) expect(evening[i] - daylight[i]).toBeGreaterThan(8)
  await page.keyboard.press('h')
  await expect(page.locator('#lamp-0')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('#lamp-1')).toHaveAttribute('aria-pressed', 'true')
})
