import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'
import { circuits } from '../src/game/circuit.ts'

const grid = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
const storage = (page: Page) => page.evaluate(() => localStorage.getItem('apex.garage.v1'))
const route = circuits[1]
const hash = `#race/1/${encodeURIComponent(route.name)}/reverse/snow/night/solo/5/5/hard`
async function receive(page: Page, fragment = hash) {
  await page.evaluate((value) => {
    location.hash = value
  }, fragment)
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('')
}

test('copy reads the current draft, including direction, without applying or exposing local preferences', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const pad = {
      id: 'Share pad',
      index: 0,
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (link: string) => {
          document.body.dataset.copy = link
        },
      },
    })
  })
  async function press(index: number) {
    await page.evaluate(async (i) => {
      const button = navigator.getGamepads()[0]?.buttons[i]
      if (!button) throw new Error('Missing gamepad')
      for (const pressed of [true, false]) {
        Object.assign(button, { pressed, value: Number(pressed) })
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      }
    }, index)
  }
  await page.goto('/?private-data=hidden#unrelated')
  await grid(page)
  await page.click('#solo')
  const before = await storage(page)
  await page.click('#setup')
  for (const [field, value] of Object.entries({
    layout: String(route.index),
    direction: 'reverse',
    time: 'night',
    weather: 'snow',
    laps: '5',
    opponents: '5',
    difficulty: 'hard',
  }))
    await page.click(`label:has([name="${field}"][value="${value}"])`)
  await page.focus('#options .action')
  await press(14)
  await expect(page.locator('#copy-race')).toBeFocused()
  await press(0)
  await expect(page.locator('#copy-race')).toHaveText('已复制')
  await expect(page.locator('body')).toHaveAttribute(
    'data-copy',
    `https://maizhibin.github.io/ApexDuel/${hash}`,
  )
  await page.click('label:has([value=forward])')
  await expect(page.locator('#copy-race')).toHaveText('复制链接')
  await press(1)
  await expect(page.locator('dialog')).toBeHidden()
  expect(await storage(page)).toBe(before)
  await receive(page)
  await expect(page.locator('#apply-race')).toBeFocused()
  await press(0)
  await expect(page.locator('dialog')).toBeHidden()
  await expect(page.locator('#setup')).toHaveAttribute('data-direction', 'reverse')
})

test('link preview is opt-in, supports hash changes and keeps the recipient garage on reload', async ({
  page,
}) => {
  const saved = JSON.stringify({
    mode: 'duel',
    duelOpponents: 2,
    vehicles: ['f296', 'r8'],
    laps: 3,
    setup: [
      {
        manual: true,
        raceNumber: 71,
        primaryColor: '#aabbcc',
        tyre: 'wet',
        lamps: 'on',
        minimum: 0,
        maximum: 0,
        lock: 35,
      },
    ],
  })
  await page.addInitScript((saved) => {
    if (!localStorage.getItem('apex.garage.v1')) {
      localStorage.setItem('apex.garage.v1', saved)
      localStorage.setItem('apex.guide', 'off')
      localStorage.setItem('apex.view.0', 'bumper')
    }
  }, saved)
  await page.goto(`/?keep=yes${hash}`)
  await grid(page)
  await expect(page.locator('#shared-info')).toContainText(route.name)
  await expect(page.locator('#shared-info')).toContainText('AI × 5 · 专业')
  await expect(page.locator('#duel')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  expect(await storage(page)).toBe(saved)
  expect(new URL(page.url()).search).toBe('?keep=yes')
  await receive(page)
  await page.keyboard.press('Enter')
  await expect(page.locator('#solo')).toHaveAttribute('aria-pressed', 'true')
  expect(JSON.parse((await storage(page)) ?? '{}')).toMatchObject({
    circuit: route.name,
    reversed: true,
    laps: 5,
    mode: 'solo',
    opponents: 5,
    duelOpponents: 2,
    weather: 'snow',
    time: 'night',
    difficulty: 'hard',
    vehicles: ['f296', 'r8'],
    setup: [
      { manual: true, raceNumber: 71, primaryColor: '#aabbcc', tyre: 'wet', lamps: 'on', lock: 35 },
      {},
    ],
  })
  await page.reload()
  await grid(page)
  await expect(page.locator('dialog')).toBeHidden()
  await expect(page.locator('#setup')).toContainText(route.name)
  await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.p1')).toHaveAttribute('data-view', 'bumper')
})

test.describe('portable touch controls', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('offline clipboard denial reveals a selectable public link without a file path', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async () => {
            throw new Error('denied')
          },
        },
      }),
    )
    await page.goto(pathToFileURL(resolve('dist/APEX-DUEL.html')).href)
    await grid(page)
    await page.tap('#trial')
    await page.tap('#setup')
    await page.tap('#copy-race')
    const link = page.locator('#race-link')
    const value = await link.inputValue()
    expect(value).toMatch(
      /^https:\/\/maizhibin\.github\.io\/ApexDuel\/#race\/1\/[^/]+\/forward\/clear\/day\/trial\/1$/,
    )
    await expect(link).toBeFocused()
    const selection = () =>
      link.evaluate((el: HTMLInputElement) =>
        el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0),
      )
    expect(await selection()).toBe(value)
    for (let tap = 0; tap < 2; tap++) {
      await link.tap()
      expect(await selection()).toBe(value)
    }
    await page.setViewportSize({ width: 844, height: 390 })
    await link.tap()
    expect(await selection()).toBe(value)
    await page.tap('#dismiss-link')
    await page.tap('#options .action')
    await receive(page, new URL(value).hash)
    await expect(page.locator('#shared-info')).toContainText('单圈计时赛')
    await page.tap('dialog footer .secondary')
    await expect(page.locator('dialog')).toBeHidden()
  })
})

test('unrecognised fragments, active cups and replays cannot alter the current race', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.goto(`/${hash}/unsupported`)
  await grid(page)
  await expect(page.locator('dialog')).toBeHidden()
  await page.click('#cup')
  await receive(page)
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'cup')
  await page.click('[data-cmd=cup-enter]')
  await receive(page)
  await expect(page.locator('body')).toHaveAttribute('data-status', 'countdown')
  await page.keyboard.down('w')
  for (let i = 0; i < 32; i++) await page.clock.fastForward(250)
  await page.keyboard.up('w')
  const before = await storage(page)
  await receive(page)
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing')
  await page.keyboard.press('Escape')
  await page.click('.replay-launch')
  await receive(page)
  await expect(page.locator('#replay-close')).toBeVisible()
  await page.click('#replay-close')
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  expect(await storage(page)).toBe(before)
})
