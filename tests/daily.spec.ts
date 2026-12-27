import { expect, type Page, test } from '@playwright/test'
import { dailyRace } from '../src/game/daily.ts'
import { compounds, recommended } from '../src/game/setup.ts'
import { readShare } from '../src/game/share.ts'

const midnight = Date.parse('2027-01-01T00:00:00+08:00')
const ready = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
const storage = (page: Page) => page.evaluate(() => localStorage.getItem('apex.garage.v1'))

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(midnight)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (link: string) => (document.body.dataset.link = link) },
    })
  })
})

test('daily edits are reversible, keep assists and freeze the copied conditions across midnight', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  await page.click('#solo')
  const before = await storage(page)
  const saved = await page.getAttribute('#setup', 'aria-label')
  await page.click('#setup')
  await page.click('label[for=guide-option]')
  await page.click('#copy-race')
  await expect(page.locator('#copy-race')).toHaveText('已复制')
  await page.click('#daily')
  await expect(page.locator('#copy-race')).toHaveText('复制链接')
  await expect(page.locator('#guide-option')).not.toBeChecked()
  const today = dailyRace('solo', midnight)
  await expect(page.locator('#forecast')).toContainText(compounds[recommended[today.rules.weather]].name)
  await page.clock.setFixedTime(midnight + 86400000)
  await page.click('#copy-race')
  const url = new URL((await page.getAttribute('body', 'data-link')) ?? '')
  const shared = readShare(url.hash)
  expect(shared?.circuit).toBe(today.circuit)
  expect(shared?.rules).toEqual(today.rules)
  expect(shared?.laps).toBe(today.laps)
  await page.click('#daily')
  const tomorrow = dailyRace('solo', midnight + 86400000)
  await expect(page.locator('[name=layout]:checked')).toHaveValue(String(tomorrow.circuit.index))
  await page.click('label:has([name=time][value=night])')
  await expect(page.locator('#daily')).not.toHaveAttribute('data-filled', '')
  await page.click('#dialog .close')
  expect(await storage(page)).toBe(before)
  await page.reload()
  await ready(page)
  await expect(page.locator('#setup')).toHaveAttribute('aria-label', saved ?? '')
})

test('daily shortcuts preview before applying and never replay over later choices on refresh', async ({
  page,
}) => {
  await page.goto('/#today/duel')
  await ready(page)
  await expect(page.locator('#modal-title')).toHaveText('今日推荐')
  await expect(page.locator('#shared-info')).toContainText(dailyRace('duel', midnight).circuit.name)
  await page.click('#dialog .close')
  expect(await storage(page)).toBeNull()
  await page.goto('/#today/trial')
  await page.click('#apply-race')
  await expect(page.locator('#trial')).toHaveAttribute('aria-pressed', 'true')
  const today = dailyRace('trial', midnight)
  await expect(page.locator('#setup')).toContainText(today.circuit.name)
  expect(new URL(page.url()).hash).toBe('')
  await page.clock.setFixedTime(midnight + 86400000)
  await page.reload()
  await ready(page)
  await expect(page.locator('#dialog')).toBeHidden()
  await expect(page.locator('#setup')).toContainText(today.circuit.name)
  await page.click('#setup')
  await page.locator('[for=ghost-option]').click()
  const ghost = await page.isChecked('#ghost-option')
  await page.click('#daily')
  expect(await page.isChecked('#ghost-option')).toBe(ghost)
})

test.describe('touch daily settings', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('the recommendation, close and confirm targets stay separate on compact screens', async ({
    page,
  }) => {
    // The 13-event calendar now reaches the Nordschleife four days later.
    const ringDay = midnight + 4 * 86_400_000
    await page.clock.setFixedTime(ringDay)
    await page.goto('/')
    await ready(page)
    await page.tap('#setup')
    await page.tap('label:has([name=opponents][value="2"])')
    const difficulty = page.locator('#difficulty-field input:checked')
    await expect(difficulty).toBeEnabled()
    await page.tap('#daily')
    await expect(difficulty).toBeDisabled()
    await expect(page.locator('#layouts')).toHaveAttribute('data-group', 'ring')
    for (const [width, height] of [
      [320, 480],
      [375, 667],
      [390, 844],
      [480, 260],
      [568, 260],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      await page.tap('[data-cmd=f1]')
      await expect(page.locator('#dialog')).toBeVisible()
      const fits = await page.locator('dialog').evaluate((d) => {
        const rect = (id: string) => d.querySelector(id)?.getBoundingClientRect()
        const daily = rect('#daily')
        const close = rect('.close')
        const submit = rect('#options .action')
        return (
          daily &&
          close &&
          submit &&
          daily.right <= close.left &&
          submit.bottom <= d.getBoundingClientRect().bottom &&
          d.scrollHeight <= d.clientHeight &&
          d.scrollWidth <= d.clientWidth
        )
      })
      expect(fits, `${width}×${height}`).toBe(true)
    }
    await page.tap('#daily')
    await page.tap('#options .action')
    await page.reload()
    await ready(page)
    await expect(page.locator('#setup')).toContainText(dailyRace('duel', ringDay).circuit.name)
  })
})
