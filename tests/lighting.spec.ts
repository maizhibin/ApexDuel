import { expect, type Page, test } from '@playwright/test'
import { openGrid, openTracks } from './navigation.ts'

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
  await openGrid(page)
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

test('returning to the Nordschleife keeps both shadow samplers valid', async ({ page }) => {
  test.slow()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (/THREE.WebGLProgram: Shader Error|WebGL.*(?:INVALID_|OUT_OF_MEMORY)/i.test(msg.text()))
      errors.push(msg.text())
  })
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.goto('/')
  await openTracks(page)
  for (const [pass, track] of ['ring', 'original', 'ring'].entries()) {
    if (pass) await page.click('#selection-home')
    await page.locator(`[data-track][data-class="${track}"]`).first().click()
    if (pass === 2) await page.click('[data-reverse=true]')
    await openGrid(page)
    await expect(page.locator('#setup')).toHaveAccessibleName(
      track === 'ring' ? /纽博格林北环/ : /云峰国际赛道/,
    )
    // Evict the local maps after a GPU restart. Without detaching old
    // disposal listeners, the switch to the next course raises INVALID_OPERATION.
    const valid = await page.locator('#track').evaluate(async (element, restart) => {
      const gl = (element as HTMLCanvasElement).getContext('webgl2')
      if (!gl || gl.isContextLost() || gl.getError() !== gl.NO_ERROR) return false
      const ext = restart && gl.getExtension('WEBGL_lose_context')
      if (ext) {
        await new Promise<void>((resolve) => {
          element.addEventListener('webglcontextrestored', () => resolve(), { once: true })
          element.addEventListener(
            'webglcontextlost',
            () => setTimeout(() => ext.restoreContext(), 100),
            { once: true },
          )
          ext.loseContext()
        })
      }
      return !gl.isContextLost() && gl.getError() === gl.NO_ERROR
    }, pass === 0)
    expect(valid).toBe(true)
  }
  expect(errors).toEqual([])
})
