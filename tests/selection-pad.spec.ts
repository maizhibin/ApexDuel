import { expect, type Page, test } from '@playwright/test'
import { openTracks } from './navigation.ts'

const confirm = 0
const back = 1
const start = 9
const up = 12
const down = 13
const left = 14
const right = 15

async function load(page: Page, guide = false) {
  await page.addInitScript(() => {
    const slots: (Gamepad | null)[] = []
    Object.defineProperty(navigator, 'getGamepads', { value: () => slots })
  })
  await page.goto('/')
  if (!guide) await openTracks(page)
  await expect(page.locator('#track-next')).toBeVisible({ timeout: 20000 })
}

// A sparse index and identical device names exercise physical slot assignment.
async function input(page: Page, index: number, buttons: Record<number, number>) {
  await page.evaluate(
    async ({ index, buttons }) => {
      const slots = navigator.getGamepads()
      const pad = slots[index] ?? {
        index,
        id: 'Identical standard controller',
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
      }
      for (const [key, value] of Object.entries(buttons)) {
        Object.assign(pad.buttons[Number(key)], { value, pressed: value >= 0.5, touched: value > 0 })
      }
      if (!slots[index]) {
        Object.assign(slots, { [index]: pad })
        window.dispatchEvent(new Event('gamepadconnected'))
      }
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    },
    { index, buttons },
  )
}

async function press(page: Page, index: number, button: number) {
  await input(page, index, { [button]: 1 })
  await input(page, index, { [button]: 0 })
}

test('the guide accepts both controllers, reads the triggers and leaves saved input choices alone', async ({
  page,
}) => {
  await load(page, true)
  await input(page, 0, {})
  await input(page, 2, {})
  const opt = page.locator('#brief-opt')
  await press(page, 0, left)
  await expect(opt).toBeFocused()
  await press(page, 0, confirm)
  await expect(opt).toBeChecked()
  await press(page, 0, right)
  await press(page, 0, confirm)
  await expect(page.locator('[data-device=pad]')).toHaveAttribute('aria-pressed', 'true')
  await input(page, 0, { 7: 0.75 })
  await expect(page.locator('#brief-bindings .held')).toHaveText('RT')
  await input(page, 0, { 7: 0 })
  await input(page, 2, { 6: 0.6 })
  await expect(page.locator('#brief-bindings .held')).toHaveText('LT')
  await input(page, 2, { 6: 0 })
  await expect(page.locator('#brief-bindings .held')).toHaveCount(0)
  await press(page, 2, start)
  await expect(page.locator('#brief-speeds')).toBeVisible()
  await press(page, 2, back)
  await expect(page.locator('#dialog')).toBeHidden()
  await expect(page.locator('#track-next')).toBeFocused()
  await page.reload()
  await expect(page.locator('#track-next')).toBeVisible()
  await expect(page.locator('#dialog')).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('apex.input.0'))).toBeNull()
})

test('a held Start advances one screen and preview inputs must be released before driving', async ({
  page,
}) => {
  await load(page)
  await input(page, 0, {})
  await input(page, 2, {})
  const body = page.locator('body')
  const next = page.locator('#track-next')
  // The third controller is unassigned. Its wake-up press must not confirm a page.
  await input(page, 3, { [confirm]: 1 })
  await expect(body).toHaveAttribute('data-screen', 'tracks')
  await input(page, 3, { [confirm]: 0 })
  await input(page, 0, { [start]: 1 })
  await expect(body).toHaveAttribute('data-screen', 'cars')
  await input(page, 0, { [start]: 1 })
  await expect(page.locator('#car-start')).toBeFocused()
  await input(page, 0, { [start]: 0 })
  await press(page, 2, back)
  await expect(next).toBeFocused()
  await press(page, 0, confirm)
  await expect(body).toHaveAttribute('data-screen', 'cars')
  await input(page, 2, { 7: 1, 11: 1 })
  await input(page, 0, { [start]: 1 })
  await expect(body).toHaveAttribute('data-status', 'countdown')
  await input(page, 0, { [start]: 0 })
  await expect(body).toHaveAttribute('data-status', 'racing', { timeout: 8000 })
  const driver = page.locator('#panel-1')
  await expect(driver).not.toHaveAttribute('data-rear')
  await expect(driver.locator('.speed')).toHaveText('0')
  await input(page, 2, { 7: 0, 11: 0 })
  await input(page, 2, { 7: 1, 11: 1 })
  await expect(driver).toHaveAttribute('data-rear')
  await expect(page.locator('#panel-0')).not.toHaveAttribute('data-rear')
  await expect.poll(async () => Number(await driver.locator('.speed').textContent())).toBeGreaterThan(5)
})

test('the D-pad crosses each scrolling strip and A selects the focused card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await load(page)
  await input(page, 0, {})
  async function selectLast(attribute: 'data-track' | 'data-car') {
    const cards = page.locator(`#selection button[${attribute}]:visible`)
    const count = await cards.count()
    expect(count).toBeGreaterThan(1)
    await press(page, 0, up)
    await expect(page.locator(`#selection [${attribute}]:focus`)).toHaveCount(1)
    const firstFocus = await cards.evaluateAll((nodes) => nodes.findIndex((n) => n.matches(':focus')))
    for (let i = firstFocus; i > 0; i--) await press(page, 0, left)
    await expect(cards.first()).toBeFocused()
    for (let i = 1; i < count; i++) {
      await press(page, 0, right)
      await expect(cards.nth(i)).toBeFocused()
    }
    await expect(cards.last()).toBeInViewport()
    await press(page, 0, left)
    const chosen = cards.nth(count - 2)
    await expect(chosen).toBeFocused()
    await press(page, 0, confirm)
    await expect(chosen).toHaveAttribute('aria-pressed', 'true')
    for (const direction of [up, down]) {
      await press(page, 0, direction)
      await expect(page.locator('#selection :focus, .topbar :focus')).toHaveCount(1)
    }
  }
  await selectLast('data-track')
  const selected = page.locator('#selection [data-track][aria-pressed=true]')
  const track = await selected.getAttribute('data-track')
  await press(page, 0, start)
  await selectLast('data-car')
  await press(page, 0, back)
  await expect(selected).toHaveAttribute('data-track', track ?? '')
  await press(page, 0, left)
  await expect(page.locator('#grid-preview')).toBeFocused()
  await press(page, 0, confirm)
  await expect(page.locator('#start')).toBeVisible()
  await press(page, 0, back)
  await expect(selected).toHaveAttribute('data-track', track ?? '')
  await expect(page.locator('#track-next')).toBeFocused()
})
