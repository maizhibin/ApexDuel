import { expect, type Page, test } from '@playwright/test'

// At launch the scenery stays put. Look for pixels crossed and then cleared
// by a dark blade in each pane, without tying the test to a GPU or exact RGB.
async function sweepCoverage(page: Page) {
  const clip = await page.locator('#track').boundingBox()
  if (!clip) throw new Error('No racing canvas')
  const sample = async () => {
    const png = await page.screenshot({
      clip,
      style: 'main > :not(#track) { visibility:hidden !important }',
    })
    return `data:image/png;base64,${png.toString('base64')}`
  }
  const frames = [await sample()]
  for (let i = 0; i < 2; i++) {
    await page.clock.fastForward(250)
    frames.push(await sample())
  }
  return page.evaluate(async (urls) => {
    const data = await Promise.all(
      urls.map(async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = 960
        canvas.height = 540
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Cannot read the launch frames')
        ctx.drawImage(image, 0, 0, 960, 540)
        return ctx.getImageData(0, 0, 960, 540).data
      }),
    )
    return [0, 480].map((start) => {
      let cleared = 0
      for (let y = 103; y < 281; y++)
        for (let x = start + 84; x < start + 396; x++) {
          const i = (y * 960 + x) * 4
          const brightness = (frame: number) => data[frame][i] + data[frame][i + 1] + data[frame][i + 2]
          if (brightness(0) > 220 && brightness(1) < 148 && brightness(2) > 220) cleared++
        }
      return cleared / (178 * 312)
    })
  }, frames)
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`rain on GT windshield and cockpit respects motion preference (${reducedMotion})`, async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (/shader error|feedback loop|INVALID_OPERATION/i.test(m.text())) errors.push(m.text())
    })
    await page.setViewportSize({ width: 1280, height: 760 })
    await page.emulateMedia({ reducedMotion })
    await page.clock.install({ time: new Date(2026, 0, 1) })
    await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
    await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
    await page.goto('/')
    await expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
    await page.click('#setup')
    await page.locator('#weather-field').getByText('雨天', { exact: true }).click()
    await page.click('#options .action')
    await page.keyboard.press('c')
    await page.keyboard.press('m')
    await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'windshield')
    await expect(page.locator('#panel-1')).toHaveAttribute('data-view', 'cockpit')
    await page.click('#start')
    await expect(page.locator('body')).toHaveAttribute('data-status', 'countdown')
    for (const cleared of await sweepCoverage(page)) {
      if (reducedMotion === 'reduce') expect(cleared).toBeLessThan(0.001)
      else {
        expect(cleared).toBeGreaterThan(0.003)
        expect(cleared).toBeLessThan(0.09)
      }
    }
    expect(errors).toEqual([])
  })
}
