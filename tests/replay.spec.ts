import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'
import { keyboardLap } from './drive-lap.ts'

const offline = pathToFileURL(resolve('dist/APEX-DUEL.html')).href
const storage = (page: Page) => page.evaluate(() => JSON.stringify(localStorage))
const position = async (page: Page) => Number(await page.inputValue('#replay-seek'))
async function ticks(page: Page, count: number) {
  for (let i = 0; i < count; i++) await page.clock.fastForward(250)
}
async function load(page: Page, url = '/') {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 3))
  await page.goto(url)
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
  await page.click('#sound')
  return errors
}

test('paused six-car replay supports pad, keys, seeking and precise return to both screens', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 960, height: 540 })
  await page.addInitScript(() => {
    const pad = {
      id: 'Replay controller',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
    localStorage.setItem(
      'apex.garage.v1',
      JSON.stringify({
        mode: 'duel',
        duelOpponents: 4,
        weather: 'showers',
        setup: [
          null,
          { tyre: 'auto', lamps: 'auto', minimum: 0, maximum: 0, lock: 32, primaryColor: '#12abcf' },
        ],
      }),
    )
  })
  const errors = await load(page)
  async function press(index: number) {
    for (const pressed of [true, false]) {
      await page.evaluate(
        ({ index, pressed }) => {
          const button = navigator.getGamepads()[0]?.buttons[index]
          if (button) Object.assign(button, { pressed, value: Number(pressed) })
        },
        { index, pressed },
      )
      await page.clock.fastForward(32)
    }
  }
  await page.click('#start')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  await ticks(page, 44)
  await page.keyboard.up('w')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('Escape')
  const saved = await storage(page)
  const times = await page.locator('.clock time').allTextContents()
  await page.click('.replay-launch')
  await expect(page.locator('#replay-driver option')).toHaveCount(6)
  await page.keyboard.press('Space')
  await page.keyboard.press('c')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('s')
  await expect(page.locator('#replay-driver')).toHaveValue('1')
  expect(await page.locator('#replay').evaluate((el) => el.style.getPropertyValue('--paint'))).toBe(
    '#12abcf',
  )
  await expect(page.locator('#replay-camera')).toHaveValue('follow')
  await expect(page.locator('#replay-rate')).toHaveValue('0.5')
  await page.keyboard.press('ArrowRight')
  await page.clock.fastForward(32)
  expect(await position(page)).toBeCloseTo(2)
  await page.keyboard.press('Period')
  await page.clock.fastForward(32)
  expect(await position(page)).toBeCloseTo(2 + 1 / 30)
  await press(3)
  await press(13)
  await press(2)
  await expect(page.locator('#replay-camera')).toHaveValue('aerial')
  await expect(page.locator('#replay-driver')).toHaveValue('2')
  await expect(page.locator('#replay-rate')).toHaveValue('0.25')
  await press(3)
  await press(3)
  await expect(page.locator('#replay-camera')).toHaveValue('director')
  const label = await page.locator('#replay-badge').textContent()
  expect(label).toMatch(/争位|重刹|俯拍|迎面|跟车/)
  await press(3)
  await expect(page.locator('#replay-camera')).toHaveValue('trackside')
  await expect(page.locator('#replay-badge')).toHaveText('REPLAY')
  await press(0)
  const cursor = await position(page)
  await page.clock.fastForward(1000)
  expect((await position(page)) - cursor).toBeCloseTo(0.25)
  const slider = await page.locator('#replay-seek').boundingBox()
  expect(slider).toBeTruthy()
  if (!slider) throw new Error('Missing progress slider')
  await page.mouse.move(slider.x + slider.width * 0.7, slider.y + slider.height / 2)
  await page.mouse.down()
  await page.mouse.move(slider.x + slider.width * 0.5, slider.y + slider.height / 2, { steps: 4 })
  await ticks(page, 2)
  expect(await position(page)).toBeCloseTo(4, 1)
  await page.mouse.up()
  await ticks(page, 3)
  expect(await position(page)).toBeGreaterThan(4.06)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('#replay-play')).toHaveAccessibleName('播放回放')
  for (const key of ['h', 'm', 'l', 'i', 'g']) await page.keyboard.press(key)
  await press(5)
  await expect(page.locator('#replay-reveal')).toBeVisible()
  await press(1)
  await expect(page.locator('#replay')).toHaveCount(0)
  await expect(page.locator('.replay-launch')).toBeFocused()
  expect(await page.locator('.clock time').allTextContents()).toEqual(times)
  expect(await storage(page)).toBe(saved)
  await press(0)
  await expect(page.locator('#replay')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.click('.pause-list .action')
  await ticks(page, 1)
  await expect(page.locator('#drivers')).toBeVisible()
  await expect(page.locator('#panel-0 time')).toHaveText('00:08.250')
  expect(errors).toEqual([])
})

test.describe('touch replay', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 812, height: 375 },
    reducedMotion: 'reduce',
  })
  test('the offline player scrubs and rotates in place without the live pause button', async ({
    page,
  }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
    const errors = await load(page, offline)
    await page.tap('#start')
    await ticks(page, 28)
    await page.tap('#pause')
    await page.tap('.replay-launch')
    await expect(page.locator('#pause')).toBeHidden()
    await expect(page.locator('#replay-play')).toHaveAccessibleName('播放回放')
    await page.selectOption('#replay-driver', '1')
    await page.selectOption('#replay-camera', 'director')
    await page.selectOption('#replay-rate', '0.5')
    await page.tap('#replay-seek')
    await ticks(page, 1)
    expect(await position(page)).toBeCloseTo(2, 1)
    await expect(page.locator('#replay-badge')).toHaveText('迎面')
    await page.selectOption('#replay-driver', '0')
    await page.tap('#replay-photo')
    await page.tap('#photo-back')
    await expect(page.locator('#replay-camera')).toHaveValue('director')
    await expect(page.locator('#replay-driver')).toHaveValue('0')
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 812, height: 375 },
    ]) {
      await page.setViewportSize(viewport)
      await ticks(page, 1)
      const fits = await page.locator('#replay').evaluate((root) =>
        [...root.querySelectorAll('input,select,button')].every((element) => {
          const box = element.getBoundingClientRect()
          return box.x >= 0 && box.y >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
        }),
      )
      expect(fits).toBe(true)
      expect(await position(page)).toBeCloseTo(2, 1)
      await page.tap('#replay-hide')
      await page.tap('#replay-reveal')
    }
    await page.tap('#replay-close')
    await expect(page.locator('#dialog')).toHaveAttribute('data-mode', 'pause')
    await expect(page.locator('.pause-list')).toBeVisible()
    expect(errors).toEqual([])
  })
})

test('reviewing a completed trial never writes a second time or changes the report', async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.setViewportSize({ width: 800, height: 450 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    localStorage.setItem('apex.garage.v1', JSON.stringify({ mode: 'trial', circuit: '飞翼高速环道' }))
  })
  const errors = await load(page)
  await page.click('#start')
  const driver = keyboardLap(page, 'trial')
  await driver.driveUntil(() => driver.race.trial?.completed === 1)
  await driver.release()
  await expect(page.locator('#panel-0 .current')).toHaveText('2')
  await page.keyboard.press('Escape')
  await page.click('[data-cmd=end-trial]')
  await expect(page.locator('#modal-title')).toHaveText('首次完赛')
  await page.setViewportSize({ width: 320, height: 568 })
  await ticks(page, 1)
  const result = await page.locator('#dialog').innerText()
  const saved = await storage(page)
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      document.body.dataset.unexpectedWrite = 'true'
      throw new Error('unexpected replay write')
    }
  })
  expect(
    await page.locator('#dialog footer').evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
  ).toBe(true)
  await page.click('.replay-launch')
  await expect(page.locator('#replay-driver')).toBeDisabled()
  await expect(page.locator('#replay-end')).toHaveText('00:20.0')
  await page.selectOption('#replay-camera', 'director')
  await page.click('#replay-finish')
  await ticks(page, 1)
  expect(await position(page)).toBeCloseTo(17, 1)
  await page.keyboard.press('End')
  await ticks(page, 1)
  await expect(page.locator('#replay-play')).toHaveAccessibleName('重新播放')
  await expect(page.locator('#replay-badge')).toHaveText('冲线')
  await page.click('#replay-play')
  await ticks(page, 2)
  expect(await position(page)).toBeLessThan(0.6)
  await page.click('#replay-close')
  expect(await page.locator('#dialog').innerText()).toBe(result)
  await expect(page.locator('body')).not.toHaveAttribute('data-unexpected-write', 'true')
  expect(await storage(page)).toBe(saved)
  await page.click('#dialog footer .action')
  await page.keyboard.press('Escape')
  await expect(page.locator('.replay-launch')).toHaveCount(0)
  expect(errors).toEqual([])
})
