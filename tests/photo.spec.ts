import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'

const offline = pathToFileURL(resolve('dist/APEX-DUEL.html')).href
const tick = (page: Page) => page.clock.fastForward(100)
const cursor = (page: Page) => page.inputValue('#replay-seek')

async function start(page: Page, url = '/') {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.addInitScript(() => {
    const pad = {
      id: 'Photo controller',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
  })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.goto(url)
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
  await page.click('#sound')
  await page.click('#start')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  for (let i = 0; i < 35; i++) await page.clock.fastForward(250)
  await page.keyboard.up('w')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('Escape')
  await page.click('.replay-launch')
  await page.selectOption('#replay-driver', '1')
  await page.selectOption('#replay-camera', 'aerial')
  await tick(page)
  await page.clock.fastForward(1200)
  return errors
}
async function pad(page: Page, index: number) {
  for (const pressed of [true, false]) {
    await page.evaluate(
      ({ index, pressed }) => {
        const b = navigator.getGamepads()[0]?.buttons[index]
        if (b) Object.assign(b, { value: Number(pressed), pressed })
      },
      { index, pressed },
    )
    await tick(page)
  }
}
async function preview(page: Page) {
  const img = page.locator('#photo-print img')
  await expect(img).toBeVisible()
  return img.evaluate(async (element: HTMLImageElement) => {
    await element.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 90
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(element, 0, 0, 160, 90)
    const pixels = ctx.getImageData(0, 0, 160, 90).data
    // Compare the subject and signature strip independently. Blank or
    // transparent WebGL readbacks must not pass by file dimensions alone.
    const tone = (a: number, b: number) =>
      pixels.slice(a * 640, b * 640).reduce((sum, n, i) => (i % 4 === 3 ? sum : sum + n), 0)
    return {
      width: element.naturalWidth,
      height: element.naturalHeight,
      body: tone(0, 63),
      foot: tone(76, 90),
    }
  })
}

test('a frozen replay exports a HUD-free full resolution PNG and an optional signature', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 960, height: 540 })
  const errors = await start(page)
  const before = await cursor(page)
  const saved = await page.evaluate(() => JSON.stringify(localStorage))
  let downloads = 0
  page.on('download', () => downloads++)
  await page.click('#replay-photo')
  await expect(page.locator('#photo-mark')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.photo-top')).toContainText('P2')
  await page.click('#photo-take')
  const clean = await preview(page)
  expect(clean.width).toBe(1920)
  expect(clean.height).toBe(1080)
  expect(clean.body).toBeGreaterThan(150000)
  expect(downloads).toBe(0)
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#photo-save')])
  const bytes = await readFile(await download.path())
  expect(bytes.subarray(1, 4).toString()).toBe('PNG')
  expect(bytes.readUInt32BE(16)).toBe(1920)
  expect(bytes.readUInt32BE(20)).toBe(1080)
  await page.click('#photo-edit')
  await page.keyboard.press('i')
  await page.keyboard.press('Space')
  const signed = await preview(page)
  expect(Math.abs(clean.body - signed.body) / clean.body).toBeLessThan(0.001)
  expect(signed.foot).not.toBe(clean.foot)
  await page.keyboard.press('Escape')
  await page.mouse.move(450, 220)
  await page.mouse.down()
  await page.mouse.move(620, 271, { steps: 4 })
  await page.mouse.up()
  await page.mouse.wheel(0, -120)
  await tick(page)
  await expect(page.locator('#photo-ratio')).not.toHaveText('1.0×')
  await page.keyboard.press('m')
  await page.keyboard.press('ArrowLeft')
  await page.click('#photo-take')
  const rotated = await preview(page)
  expect(rotated.body).not.toBe(signed.body)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await tick(page)
  await expect(page.locator('#photo-mode')).toHaveCount(0)
  expect(await cursor(page)).toBe(before)
  await expect(page.locator('#replay-play')).toHaveAccessibleName('播放回放')
  await expect(page.locator('#replay-camera')).toHaveValue('aerial')
  await expect(page.locator('#replay-driver')).toHaveValue('1')
  await pad(page, 9)
  await pad(page, 5)
  await pad(page, 3)
  await pad(page, 2)
  await expect(page.locator('#photo-mark')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#photo-ratio')).not.toHaveText('1.0×')
  await pad(page, 0)
  await expect(page.locator('#photo-print')).toBeVisible()
  await pad(page, 1)
  await pad(page, 1)
  expect(await cursor(page)).toBe(before)
  expect(downloads).toBe(1)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(saved)
  expect(errors).toEqual([])
})

test.describe('offline photo controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 812, height: 375 } })
  test('touch framing survives rotation, 320 px controls, portrait export and cancellation', async ({
    page,
  }) => {
    test.setTimeout(60000)
    const errors = await start(page, offline)
    const before = await cursor(page)
    await page.tap('#replay-photo')
    await page.tap('#photo-plus')
    await page.tap('#photo-mark')
    await page.selectOption('#photo-format', { index: 2 })
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 812, height: 375 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport)
      await tick(page)
      const fits = await page.locator('#photo-mode').evaluate((root) =>
        [...root.querySelectorAll('select,button')].every((element) => {
          const box = element.getBoundingClientRect()
          return box.x >= 0 && box.y >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
        }),
      )
      expect(fits).toBe(true)
    }
    await page.tap('#photo-take')
    const portrait = await preview(page)
    expect([portrait.width, portrait.height]).toEqual([1080, 1920])
    expect(portrait.body).toBeGreaterThan(150000)
    await page.tap('#photo-edit')
    await page.tap('#photo-reset')
    await expect(page.locator('#photo-ratio')).toHaveText('1.0×')
    await page.tap('#photo-back')
    expect(await cursor(page)).toBe(before)
    await page.tap('#replay-close')
    await expect(page.locator('#dialog')).toHaveAttribute('data-mode', 'pause')
    expect(errors).toEqual([])
  })
})
