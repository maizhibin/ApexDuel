import { expect, type Page, test } from '@playwright/test'

const ready = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
async function ticks(page: Page, count: number) {
  for (let i = 0; i < count; i++) await page.clock.fastForward(250)
}
async function manualGrid(page: Page, controllers = false) {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.addInitScript((controllers) => {
    const setup = { tyre: 'auto', lamps: 'auto', minimum: 0, maximum: 0, lock: 32, manual: true }
    localStorage.setItem(
      'apex.garage.v1',
      JSON.stringify({ vehicles: ['m4', 'm4'], setup: [setup, setup] }),
    )
    if (!controllers) Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
  }, controllers)
  await page.goto('/')
  await ready(page)
}

test('each driver can save, cancel and reset manual transmission without changing the old trial group', async ({
  page,
}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.goto('/')
  await ready(page)
  const manual = page.getByRole('switch', { name: '手动换挡' })
  async function tune(id: number) {
    await page.click(`#garage-${id}`)
    await page.click('#tune')
  }
  await tune(0)
  await expect(manual).not.toBeChecked()
  await manual.click()
  await expect(page.locator('#assist-note')).toContainText('E/Q')
  await page.click('#garage-options .action')
  await tune(1)
  await expect(manual).not.toBeChecked()
  await manual.click()
  await expect(page.locator('#assist-note')).toContainText('P/O')
  await page.keyboard.press('Escape')
  await page.reload()
  await ready(page)
  await expect(page.locator('.player[data-manual]')).toHaveCount(1)
  await expect(page.locator('.p1 .aid-badge')).toContainText('手动挡')
  await page.click('#trial')
  await page.click('#ai-settings')
  await expect(page.locator('.trial-aids')).toContainText('手动挡')
  await page.click('dialog .action')
  await tune(0)
  await page.click('[data-cmd=reset]')
  await expect(manual).not.toBeChecked()
  await page.click('#garage-options .action')
  await expect(page.locator('[data-manual]')).toHaveCount(0)
})

test('keys change only their own ratio once and a pause discards a pending tap', async ({ page }) => {
  await manualGrid(page)
  const gears = page.locator('.gear')
  await page.click('#start')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  await page.keyboard.down('e')
  await ticks(page, 24)
  await expect(gears).toHaveText(['1', '1'])
  await expect(page.locator('.p1 .feedback')).toContainText('E 升挡')
  await page.keyboard.up('e')
  await page.keyboard.down('e')
  await ticks(page, 7)
  await page.keyboard.down('e')
  await ticks(page, 2)
  await expect(gears).toHaveText(['2', '1'])
  await page.keyboard.up('e')
  await page.keyboard.press('q')
  await page.keyboard.press('p')
  await ticks(page, 1)
  await expect(page.locator('.p1 .feedback')).toHaveText('降挡保护')
  await expect(gears).toHaveText(['2', '2'])
  await page.keyboard.press('e')
  await page.keyboard.press('Escape')
  await page.keyboard.press('p')
  await page.keyboard.press('Escape')
  await ticks(page, 2)
  await expect(gears).toHaveText(['2', '2'])
})

test('standard and calibrated controllers shift together, ignore held buttons and respect source changes', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const pads = [0, 1].map((index) => ({
      id: index ? 'Custom' : 'Standard',
      index,
      connected: true,
      mapping: index ? '' : 'standard',
      axes: index ? [0, -1, -1] : [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
    }))
    localStorage.setItem(
      'apex.mapping.Custom.3.18',
      JSON.stringify({
        steer: { axis: 0, center: 0, sign: 1 },
        gas: { axis: 1, center: -1, sign: 1 },
        brake: { axis: 2, center: -1, sign: 1 },
        keys: { confirm: 6, back: 7, menu: 9, lights: 2, camera: 16 },
      }),
    )
    Object.defineProperty(navigator, 'getGamepads', { value: () => pads })
  })
  async function set(a: number[], b: number[]) {
    await page.evaluate(
      ([a, b]) => {
        for (const [index, keys] of [a, b].entries()) {
          const pad = navigator.getGamepads()[index]
          if (!pad) throw new Error('Missing controller')
          pad.buttons.forEach((button, i) => {
            const pressed = keys.includes(i)
            Object.assign(button, { pressed, touched: pressed, value: Number(pressed) })
          })
          if (index === 1) Object.assign(pad.axes, { 1: 1 })
        }
      },
      [a, b],
    )
  }
  await manualGrid(page, true)
  await ticks(page, 1)
  await page.click('#start')
  await set([7], [])
  await ticks(page, 24)
  await expect(page.locator('.player[data-input=pad]')).toHaveCount(2)
  await expect(page.locator('.feedback')).toHaveText(['限转 · A 升挡', '限转 · 确认 升挡'])
  await set([7, 0, 1], [6, 7])
  await ticks(page, 2)
  await expect(page.locator('.gear')).toHaveText(['1', '1'])
  await set([7], [])
  await ticks(page, 1)
  await set([7, 0, 3], [6, 16])
  await ticks(page, 9)
  await expect(page.locator('.gear')).toHaveText(['2', '2'])
  await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'windshield')
  await expect(page.locator('#panel-1')).toHaveAttribute('data-view', 'cockpit')
  await set([7], [])
  await ticks(page, 1)
  await set([7, 1], [7])
  await ticks(page, 1)
  await expect(page.locator('.feedback')).toHaveText(['降挡保护', '降挡保护'])
  await page.keyboard.press('e')
  await ticks(page, 1)
  await expect(page.locator('.p1')).toHaveAttribute('data-input', 'keyboard')
  await expect(page.locator('.gear')).toHaveText(['3', '2'])
})

test.describe('touch paddles', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })
  test('trial minimap stays between the readout and upshift across phone rotations', async ({
    page,
    browserName,
  }) => {
    await manualGrid(page)
    await page.tap('#trial')
    await page.tap('#start')
    await ticks(page, 14)
    for (const [width, height] of [
      [320, 480],
      [390, 844],
      [844, 390],
      [874, 292],
    ]) {
      await page.setViewportSize({ width, height })
      if (height === 292 && browserName === 'chromium') {
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Emulation.setSafeAreaInsetsOverride', {
          insets: { left: 62, right: 62, bottom: 21, top: 0 },
        })
      }
      await ticks(page, 1)
      const up = await page.locator('.p1 [data-shift=up]').boundingBox()
      const map = await page.locator('#map').boundingBox()
      const speed = await page.locator('.p1 .speedo').boundingBox()
      if (!up || !map || !speed) throw new Error('Missing touch HUD')
      expect(map.y + map.height).toBeLessThanOrEqual(up.y)
      if (width > height) expect(speed.y + speed.height).toBeLessThanOrEqual(map.y)
    }
    // A single driver can still switch from touch to the arrow-key layout.
    await page.keyboard.down('ArrowUp')
    await ticks(page, 12)
    await page.keyboard.press('p')
    await ticks(page, 2)
    await expect(page.locator('.p1 .gear')).toHaveText('2')
    await page.keyboard.press('o')
    await ticks(page, 1)
    await expect(page.locator('.p1 .feedback')).toHaveText('降挡保护')
  })

  test('six contacts keep two sticks, pedals and shifters independent', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Multiple contact input uses Chromium touch events')
    await manualGrid(page)
    const cdp = await page.context().newCDPSession(page)
    await page.tap('#start')
    async function point(selector: string, id: number) {
      const rect = await page.locator(selector).boundingBox()
      if (!rect) throw new Error(selector)
      return { id, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    }
    const points = [
      await point('.p1 .joystick', 1),
      await point('.p1 .gas', 2),
      await point('.p2 .joystick', 3),
      await point('.p2 .gas', 4),
    ]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    await ticks(page, 24)
    points.push(await point('.p1 [data-shift=up]', 5), await point('.p2 [data-shift=up]', 6))
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    await ticks(page, 8)
    await expect(page.locator('.gear')).toHaveText(['2', '2'])
    await expect(page.locator('.joystick.down,.gas.down')).toHaveCount(4)
    points[1] = await point('.p1 .pedals .brake', 2)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points })
    await expect(page.locator('.p1 .key.brake.down,.p2 .gas.down,.joystick.down')).toHaveCount(4)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(page.locator('.keys .down')).toHaveCount(0)
  })
})
