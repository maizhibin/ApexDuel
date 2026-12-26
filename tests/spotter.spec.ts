import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'

const signals = (page: Page) => page.locator('.player .spotter:visible')
async function launch(page: Page, manual = false) {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.addInitScript((manual) => {
    const setup = { tyre: 'auto', lamps: 'auto', minimum: 0, maximum: 0, lock: 32, manual }
    localStorage.setItem(
      'apex.garage.v1',
      JSON.stringify({ vehicles: ['m4', 'm4'], setup: [setup, setup] }),
    )
    localStorage.setItem('apex.view.0', 'cockpit')
    localStorage.setItem('apex.view.1', 'chase')
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
  }, manual)
  await page.goto(manual ? pathToFileURL(resolve('dist/APEX-DUEL.html')).href : '/')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
  await expect(signals(page)).toHaveCount(0)
  await page.click('#start')
  await expect(signals(page)).toHaveCount(0)
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  for (let i = 0; i < 20; i++) await page.clock.fastForward(250)
  await expect(signals(page)).toHaveCount(2)
  await expect(signals(page).first()).toHaveAttribute('data-side', 'right')
  await expect(signals(page).last()).toHaveAttribute('data-side', 'left')
  await expect(page.locator('.player .spotter[data-level="2"]')).toHaveCount(2)
}

test('side alerts follow each viewer, hide on pause and replay, and remember a separate switch', async ({
  page,
}) => {
  await launch(page)
  await page.keyboard.press('l')
  await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'false')
  await expect(signals(page)).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(signals(page)).toHaveCount(0)
  await page.click('.replay-launch')
  await expect(signals(page)).toHaveCount(0)
  await page.click('#replay-close')
  await page.locator('#dialog').getByRole('button', { name: '操作说明' }).click()
  const setting = page.getByRole('switch', { name: '盲区提示' })
  await expect(setting).toBeChecked()
  await setting.click()
  await page.getByRole('button', { name: '知道了' }).click()
  await page.keyboard.press('Escape')
  await page.clock.fastForward(100)
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing')
  await expect(signals(page)).toHaveCount(0)
  await page.reload()
  await page.click('#help')
  await expect(setting).not.toBeChecked()
})

test.describe('touch splits', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })
  test('side warnings leave the mirror, steering and paddles clear in both orientations', async ({
    page,
  }) => {
    await launch(page, true)
    for (const [width, height] of [
      [844, 390],
      [320, 568],
      [320, 480],
      [480, 320],
      [874, 292],
    ]) {
      await page.setViewportSize({ width, height })
      await page.clock.fastForward(125)
      await expect(page.locator('.paddles button:visible')).toHaveCount(4)
      await expect(signals(page)).toHaveCount(2)
      const clear = await signals(page).evaluateAll((nodes) =>
        nodes.every((node) => {
          const box = node.getBoundingClientRect()
          const panel = node.closest('.player')
          if (!panel || getComputedStyle(node).pointerEvents !== 'none') return false
          const area = panel.getBoundingClientRect()
          return (
            box.left >= area.left &&
            box.right <= area.right &&
            [
              ...panel.querySelectorAll(
                '.mirror-space,.speedo,.position,.paddles button,.joystick,.pedals,.top-info',
              ),
            ].every((el) => {
              const rect = el.getBoundingClientRect()
              return (
                box.right <= rect.left ||
                box.left >= rect.right ||
                box.bottom <= rect.top ||
                box.top >= rect.bottom
              )
            })
          )
        }),
      )
      expect(clear).toBe(true)
    }
  })
})
