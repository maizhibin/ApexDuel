import { expect, test } from '@playwright/test'
import { circuits } from '../src/game/circuit.ts'
import { makeRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { keyboardRace } from './drive-lap.ts'
import { openGrid } from './navigation.ts'

test.use({ hasTouch: true })

test('an adaptive invitation starts a scored keyboard race with the chosen opponents', async ({
  page,
}) => {
  test.setTimeout(90000)
  const track = circuits[1]
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.setViewportSize({ width: 960, height: 600 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.goto(
    `/?lang=zh-CN#race/1/${encodeURIComponent(track.name)}/forward/clear/day/solo/1/3/adaptive`,
  )
  await expect(page.locator('#shared-info')).toContainText('AI × 3 · 自适应')
  await page.click('#apply-race')
  await expect(page.locator('#solo')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#start')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'countdown')
  const lap = keyboardRace(
    page,
    makeRace(track, 1, { ...defaults, mode: 'solo', difficulty: 'adaptive', opponents: 3 }),
  )
  await lap.driveUntil(() => lap.race.elapsed >= 12)
  await expect(page.locator('#order em')).toHaveCount(4)
  await expect(page.locator('#order em').last()).toHaveText(/^\+\d+\.\d\ds$/)
  await lap.driveUntil(() => lap.race.phase === 'finished')
  await lap.release()
  const result = page.locator('dialog[data-mode=result]')
  await expect(result.locator('.summary')).toHaveText(`${track.name} · 1 圈 · 自适应 AI`)
  const field = result.locator('tbody strong')
  await expect(field).toHaveCount(4)
  expect((await field.allTextContents()).sort()).toEqual(['AI 1', 'AI 2', 'AI 3', 'P1'])
  expect(errors).toEqual([])
})

for (const language of ['zh-CN', 'en']) {
  test(`adaptive AI fits the setup row and remembers the selected level (${language})`, async ({
    page,
  }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
    await page.goto(`/?lang=${language}`)
    await openGrid(page)
    await page.click('#solo')
    await page.click('#ai-settings')
    const selected = page.locator('.difficulty input:checked')
    await expect(selected).toHaveValue('adaptive')
    const labels = page.locator('.difficulty label')
    await expect(labels).toHaveText(
      language === 'en' ? ['Easy', 'Normal', 'Adaptive', 'Pro'] : ['入门', '标准', '自适应', '专业'],
    )
    await expect(page.locator('.difficulty-note')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [320, 480],
      [320, 568],
      [480, 320],
      [568, 320],
      [844, 390],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height })
      const fits = () =>
        labels.evaluateAll((items) => {
          const row = items[0].parentElement?.getBoundingClientRect()
          const action = document.querySelector('#options .action')?.getBoundingClientRect()
          if (!row || !action || action.bottom > innerHeight) return false
          return items.every((item) => {
            const box = item.getBoundingClientRect()
            return (
              Math.abs(box.top - row.top) < 1 &&
              box.right <= row.right + 1 &&
              box.right <= innerWidth &&
              item.scrollWidth <= item.clientWidth
            )
          })
        })
      await expect.poll(fits, { message: `${width}×${height}` }).toBe(true)
    }
    await page.setViewportSize({ width: 844, height: 390 })
    for (const level of ['hard', 'adaptive']) {
      await page.locator(`.difficulty label:has([value="${level}"])`).tap()
      await expect(selected).toHaveValue(level)
      await page.tap('#options .action')
      await expect(page.locator('dialog')).toBeHidden()
      await page.reload()
      await openGrid(page)
      await page.click('#ai-settings')
      await expect(selected).toHaveValue(level)
    }
  })
}
