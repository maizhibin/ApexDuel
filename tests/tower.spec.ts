import { expect, type Page, test } from '@playwright/test'
import { openGrid } from './navigation.ts'

async function launch(page: Page, split = false) {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.addInitScript((split) => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    const manual = { tyre: 'auto', lamps: 'auto', minimum: 0, maximum: 0, lock: 32, manual: true }
    // Use the standard solo grid to sample a reproducible drafting window.
    const rules = split
      ? {
          mode: 'duel',
          duelOpponents: 4,
          circuit: '纽博格林北环',
          reversed: true,
          setup: [manual, manual],
        }
      : { mode: 'solo', opponents: 5, difficulty: 'normal' }
    localStorage.setItem('apex.garage.v1', JSON.stringify(rules))
  }, split)
  await page.goto(split ? '/?lang=en' : '/?lang=zh-CN')
  await openGrid(page)
  await expect(page.locator('#order')).toBeHidden()
  await page.click('#start')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'countdown')
  await expect(page.locator('#order')).toBeHidden()
  await page.keyboard.down('w')
  if (split) await page.keyboard.down('ArrowUp')
}

test('two stationary drivers share first place until one pulls ahead', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    localStorage.setItem('apex.garage.v1', JSON.stringify({ mode: 'duel', duelOpponents: 0 }))
  })
  await page.goto('/?lang=zh-CN')
  await openGrid(page)
  await page.click('#start')
  for (let i = 0; i < 16; i++) await page.clock.fastForward(250)
  await expect(page.locator('.player .position')).toHaveText(['并列', '并列'])
  const tower = page.locator('#order')
  await expect(tower.locator('em')).toHaveText(['并列', '并列'])
  await expect(tower.locator('b')).toHaveText(['1', '1'])
  await page.keyboard.down('ArrowUp')
  for (let i = 0; i < 4; i++) await page.clock.fastForward(250)
  await expect(tower.locator('b')).toHaveText(['1', '2'])
  await expect(tower.locator('span')).toHaveText(['P2', 'P1'])
  await expect(tower.locator('em')).toHaveText(['领先', /^\+\d\.\d\ds$/])
})

test('the tower switches from grid metres to live time and drafting uses a single assist cue', async ({
  page,
}) => {
  await launch(page)
  const gaps = page.locator('#order em')
  for (let i = 0; i < 14; i++) await page.clock.fastForward(250)
  await expect(gaps).toHaveCount(6)
  await expect(gaps.first()).toHaveText('领先')
  await expect(gaps.last()).toHaveText(/^\+\d+m$/)
  for (let i = 0; i < 25; i++) await page.clock.fastForward(250)
  await expect(page.locator('.feedback.assist:not(.warning):visible')).toHaveText(['尾流跟车'])
  const running = await gaps.allTextContents()
  expect(running.slice(1).every((label) => /^\+\d\.\d\ds$/.test(label))).toBe(true)
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  await page.clock.fastForward(1000)
  expect(await gaps.allTextContents()).toEqual(running)
  await page.keyboard.press('Escape')
  for (let i = 0; i < 4; i++) await page.clock.fastForward(250)
  await expect(page.locator('.feedback.assist')).toHaveCount(0)
  expect(await gaps.allTextContents()).not.toEqual(running)
})

test.describe('split-screen running order', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })
  test('the six-car tower leaves the map, side alerts and touch controls clear', async ({ page }) => {
    await launch(page, true)
    for (let i = 0; i < 27; i++) await page.clock.fastForward(250)
    await expect(page.locator('#map small')).toHaveText('© OpenStreetMap contributors')
    const dots = page.locator('#map circle[id^="dot-"]')
    await expect(dots).toHaveCount(6)
    expect(
      await dots.evaluateAll((nodes) =>
        nodes.every((node) => {
          const y = Number(node.getAttribute('cy'))
          return y >= 8 && y <= 116
        }),
      ),
    ).toBe(true)
    await expect(page.locator('.paddles button:visible')).toHaveCount(4)
    await expect(page.locator('#order em').first()).toHaveText('LEADER')
    await expect(page.locator('#order em').last()).toHaveText(/^\+\d\.\d\ds$/)
    for (const [width, height] of [
      [844, 390],
      [320, 568],
      [390, 844],
      [480, 320],
      [874, 292],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width, height })
      const clear = await page.locator('#order > div:visible').evaluateAll((rows) => {
        const board = [...rows, ...document.querySelectorAll('#map')]
        const controls = document.querySelectorAll(
          '.key, .joystick, .paddles button, .spotter, .feedback',
        )
        const elsewhere = [...board, ...controls]
        return (
          rows.length === 6 &&
          rows.every((row) => row.scrollWidth <= row.clientWidth + 1) &&
          board.every((row) => {
            const a = row.getBoundingClientRect()
            return (
              a.left >= 0 &&
              a.top >= 0 &&
              a.right <= innerWidth &&
              a.bottom <= innerHeight &&
              elsewhere.every((node) => {
                if (node === row) return true
                const b = node.getBoundingClientRect()
                return (
                  Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 1 ||
                  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 1
                )
              })
            )
          })
        )
      })
      expect(clear, `${width}×${height}`).toBe(true)
    }
  })
})
