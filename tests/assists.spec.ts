import { expect, type Page, test } from '@playwright/test'

const ready = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })

test('the garage shows the full snow launch time and updates it when TCS changes', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await page.click('#setup')
  await page.click('label:has(input[name=weather][value=snow])')
  await page.click('#options .action')
  await page.click('#garage-0')
  await page.click('#tune')
  await page.click('label:has(input[name=tyre][value=drift])')
  const time = page.locator('#performance strong').nth(1)
  const controlled = await time.innerText()
  const tcs = page.getByRole('switch', { name: 'TCS 牵引力控制' })
  await tcs.click()
  await expect(time).toHaveText('33.83 秒')
  await tcs.click()
  await expect(time).toHaveText(controlled)
})

test.describe('touch controls for driving aids', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('old garages retain their records, drivers save independent choices and reset restores the group', async ({
    page,
  }) => {
    test.setTimeout(55000)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
      if (localStorage.getItem('apex.garage.v1')) return
      const setup = { tyre: 'auto', lamps: 'auto', minimum: 0, maximum: 0, lock: 32 }
      localStorage.setItem(
        'apex.garage.v1',
        JSON.stringify({ setup: [setup, { ...setup, abs: 'false', tcs: 0 }] }),
      )
      localStorage.setItem(
        'apex.trials.v1',
        JSON.stringify([
          {
            key: '云峰国际赛道|F|m4|clear|day',
            time: 60,
            splits: [20, 40, 60],
            speed: 210,
            clean: true,
          },
        ]),
      )
    })
    const abs = page.getByRole('switch', { name: 'ABS 防抱死' })
    const tcs = page.getByRole('switch', { name: 'TCS 牵引力控制' })
    const tune = async (slot: number) => {
      await page.tap(`#garage-${slot}`)
      await page.tap('#tune')
    }
    await page.goto('/')
    await ready(page)
    await tune(0)
    await expect(abs).toBeChecked()
    await expect(tcs).toBeChecked()
    const braking = page.locator('#performance strong').last()
    const normal = await braking.innerText()
    await abs.tap()
    await expect(braking).not.toHaveText(normal)
    await expect(page.locator('#assist-note')).toContainText('恢复转向')
    await page.tap('dialog .close')
    await page.setViewportSize({ width: 812, height: 375 })
    await tune(1)
    await expect(abs).toBeChecked()
    await expect(tcs).toBeChecked()
    await tcs.tap()
    await page.tap('#garage-options .action')
    await tune(0)
    await expect(abs).toBeChecked()
    await abs.tap()
    await page.tap('#garage-options .action')
    await page.reload()
    await ready(page)
    await expect(page.locator('.aid-badge')).toHaveText(['ABS 关 · TCS 开', 'ABS 开 · TCS 关'])
    await tune(1)
    await expect(abs).toBeChecked()
    await expect(tcs).not.toBeChecked()
    await page.tap('dialog .close')
    await page.tap('#trial')
    await page.tap('#ai-settings')
    await expect(page.locator('.trial-time time')).toHaveText('--:--.---')
    await expect(page.locator('.trial-aids')).toHaveText('ABS 关 · TCS 开')
    await page.tap('dialog .action')
    await tune(0)
    await expect(abs).not.toBeChecked()
    await expect(tcs).toBeChecked()
    await page.tap('[data-cmd=reset]')
    await expect(abs).toBeChecked()
    await page.tap('#garage-options .action')
    await expect(page.locator('#ai-settings')).toContainText('01:00.000')
  })
})

test('a standard controller can enter tuning, reach all three switches and save with Menu', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const pad = {
      id: 'Test controller',
      index: 0,
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
  })
  async function press(button: number) {
    await page.evaluate(async (index) => {
      const key = navigator.getGamepads()[0]?.buttons[index]
      if (!key) throw new Error('Missing test controller')
      for (const value of [1, 0]) {
        Object.assign(key, { value, pressed: !!value, touched: !!value })
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      }
    }, button)
  }
  await page.goto('/')
  await ready(page)
  await page.click('#garage-0')
  for (const key of [12, 15, 15]) await press(key)
  await expect(page.locator('#tune')).toBeFocused()
  await press(0)
  await expect(page.locator('.rubber :checked')).toBeFocused()
  for (let i = 0; i < 3; i++) await press(13)
  await expect(page.locator('[name=abs]')).toBeFocused()
  await press(0)
  await press(15)
  await expect(page.locator('[name=tcs]')).toBeFocused()
  await press(0)
  await press(15)
  await expect(page.locator('[name=manual]')).toBeFocused()
  await press(0)
  await press(9)
  await expect(page.locator('dialog')).toBeHidden()
  await page.click('#garage-0')
  await page.click('#tune')
  await expect(page.locator('[name=abs]')).not.toBeChecked()
  await expect(page.locator('[name=tcs]')).not.toBeChecked()
  await expect(page.locator('[name=manual]')).toBeChecked()
})

test('the two HUDs distinguish active intervention from unassisted spin and locking', async ({
  page,
}) => {
  await page.setViewportSize({ width: 980, height: 630 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    const setup = { tyre: 'auto', lamps: 'auto', minimum: 0, maximum: 0, lock: 32 }
    localStorage.setItem(
      'apex.garage.v1',
      JSON.stringify({
        weather: 'snow',
        vehicles: ['m4', 'm4'],
        setup: [setup, { ...setup, tcs: false, abs: false }],
      }),
    )
  })
  const feedback = page.locator('.feedback')
  await page.goto('/')
  await ready(page)
  await page.click('#start')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  for (let i = 0; i < 24; i++) await page.clock.fastForward(250)
  await expect(feedback).toHaveText(['TCS 介入', '空转 · 收油'])
  await page.keyboard.up('w')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.down('s')
  await page.keyboard.down('ArrowDown')
  await page.clock.fastForward(250)
  await expect(feedback).toHaveText(['ABS 介入', '抱死 · 松刹车'])
  await expect(page.locator('.feedback.warning')).toHaveCount(1)
  await page.keyboard.up('s')
  await page.keyboard.up('ArrowDown')
  for (let i = 0; i < 4; i++) await page.clock.fastForward(250)
  await expect(page.locator('.feedback.assist')).toHaveCount(0)
})
