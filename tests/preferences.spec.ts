import { expect, type Page, test } from '@playwright/test'

const choose = (page: Page, name: string, value: number | string) =>
  page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()
const ready = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

test('confirmed grid survives reload, cancellation, car changes and switching player counts', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.goto('/')
  await ready(page)
  await page.click('#setup')
  await choose(page, 'opponents', 2)
  await page.click('#options .action')
  await page.click('#solo')
  await page.click('#setup')
  await page.click('[data-cmd=ring]')
  const choices = {
    direction: 'reverse',
    laps: 5,
    opponents: 5,
    difficulty: 'hard',
    weather: 'rain',
    time: 'night',
  }
  for (const [key, value] of Object.entries(choices)) await choose(page, key, value)
  await page.getByRole('button', { name: '确认设置' }).click()
  const route = page.locator('#setup')
  const solo = /纽博格林北环，反向，5 圈，5 名 AI，雨天 · 夜晚/
  await expect(route).toHaveAccessibleName(solo)
  await page.reload()
  await ready(page)
  await expect(route).toHaveAccessibleName(solo)
  await expect(page.locator('#solo')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#map circle')).toHaveCount(6)
  await route.click()
  await expect(page.locator('#layouts')).toHaveAttribute('data-group', 'ring')
  for (const [key, value] of Object.entries(choices))
    await expect(page.locator(`[name="${key}"]:checked`)).toHaveValue(String(value))
  await page.click('[data-cmd=original]')
  await choose(page, 'direction', 'forward')
  await choose(page, 'laps', 1)
  await page.keyboard.press('Escape')
  await expect(route).toHaveAccessibleName(solo)
  await page.click('#garage-0')
  await choose(page, 'vehicle', 'amg')
  await page.click('#garage-options .action')
  await page.keyboard.press('h')
  await page.click('#duel')
  await page.reload()
  await ready(page)
  await expect(page.locator('#duel')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3/)
  await expect(route).toHaveAccessibleName(/纽博格林北环，反向，5 圈，2 名 AI，雨天 · 夜晚/)
  await page.click('#solo')
  await expect(route).toHaveAccessibleName(solo)
  await route.click()
  await page.click('[data-cmd=f1]')
  await choose(page, 'layout', 5)
  await choose(page, 'direction', 'forward')
  await choose(page, 'laps', 1)
  await page.click('#options .action')
  await page.reload()
  await ready(page)
  await expect(route).toHaveAccessibleName(/上海.*正向，1 圈，5 名 AI/)
})

test('a prototype on the reverse lake route reloads in the same trial', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await page.click('#trial')
  await page.click('#garage-0')
  await choose(page, 'vehicle', 'nova')
  await page.click('#garage-options .action')
  await page.click('#setup')
  await choose(page, 'layout', 10)
  await choose(page, 'direction', 'reverse')
  await choose(page, 'weather', 'showers')
  await choose(page, 'time', 'dusk')
  await page.click('#options .action')
  await page.reload()
  await ready(page)
  await expect(page.locator('#trial')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#panel-0')).toHaveAttribute('data-vehicle', 'nova')
  await expect(page.locator('#setup')).toHaveAccessibleName(/镜湖山地赛道，反向，单圈计时，阵雨 · 黄昏/)
  await page.click('#setup')
  await expect(page.locator('#layouts input:checked')).toHaveValue('10')
})

test('storage denial keeps the currently confirmed course playable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/')
  await ready(page)
  await page.click('#setup')
  await choose(page, 'layout', 1)
  await choose(page, 'direction', 'reverse')
  await page.click('#options .action')
  await expect(page.locator('#setup')).toHaveAccessibleName(/飞翼高速环道，反向/)
  await page.click('#start')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 10000 })
})
