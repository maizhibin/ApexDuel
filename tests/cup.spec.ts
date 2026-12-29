import { expect, type Page, test } from '@playwright/test'
import { enterCup, scoreRound, stageSetup } from '../src/game/cup.ts'
import { makeRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { keyboardRace } from './drive-lap.ts'
import { openGrid } from './navigation.ts'

const ready = (page: Page) => openGrid(page)
const savedGrid = (page: Page) => page.evaluate(() => localStorage.getItem('apex.garage.v1'))

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})
test('a three-race cup resumes after reload, awards points once and preserves the original grid', async ({
  page,
}) => {
  test.setTimeout(175000)
  const faults: string[] = []
  page.on('pageerror', (error) => faults.push(error.message))
  await page.setViewportSize({ width: 960, height: 560 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 3))
  await page.goto('/')
  await ready(page)
  await page.click('#setup')
  await page.click('label:has(input[name=layout][value="10"])')
  await page.click('label:has(input[name=direction][value=reverse])')
  await page.click('label:has(input[name=laps][value="5"])')
  await page.click('label:has(input[name=weather][value=snow])')
  await page.click('#options .action')
  const before = await savedGrid(page)
  await page.click('#cup')
  await page.click('#cup-solo')
  await page.locator('#cup-level').selectOption('easy')
  await page.click('[data-cmd=cup-enter]')
  let cup = enterCup({ id: 'rookie', mode: 'solo', difficulty: 'easy' }, defaults)
  for (let stage = 1; stage <= 3; stage++) {
    await expect(page.locator('#setup')).toContainText(`第 ${stage}/3 站`)
    await expect(page.locator('body')).toHaveAttribute('data-mode', 'solo')
    await page.keyboard.press('h')
    const { circuit, rules, laps } = stageSetup(cup, defaults)
    const driver = keyboardRace(page, makeRace(circuit, laps, rules))
    await driver.driveUntil(() => driver.race.phase === 'finished')
    await driver.release()
    cup = scoreRound(cup, driver.race)
    await expect(page.locator('body')).toHaveAttribute('data-status', 'finished')
    const score = page.locator('.cup-score')
    await expect(score).toContainText('已保存到本机')
    await expect(score.locator('tr.human')).toHaveCount(1)
    await expect(score.locator('tbody tr')).toHaveCount(6)
    const points = (await score.locator('tbody td:last-child').allTextContents()).map(Number)
    expect(points.reduce((a, b) => a + b, 0)).toBe(28 * stage)
    expect(points).toEqual([...points].sort((a, b) => b - a))
    expect(await savedGrid(page)).toEqual(before)
    if (stage === 1) {
      for (const [width, height] of [
        [844, 390],
        [568, 268],
        [320, 568],
      ]) {
        await page.setViewportSize({ width, height })
        await page.clock.fastForward(30)
        await expect(score.locator('[data-cmd=cup-next]')).toBeInViewport({ ratio: 0.98 })
        await expect(score.locator('.round-gap').last()).toBeInViewport({ ratio: 0.98 })
      }
      await page.setViewportSize({ width: 960, height: 560 })
      const beforeReplay = await page.evaluate(() => JSON.stringify(localStorage))
      await score.locator('.replay-launch').click()
      await expect(page.locator('#replay-driver option')).toHaveCount(6)
      await page.selectOption('#replay-driver', '4')
      await page.keyboard.press('Home')
      await page.click('#replay-close')
      await expect(score.locator('.replay-launch')).toBeFocused()
      expect((await score.locator('tbody td:last-child').allTextContents()).map(Number)).toEqual(points)
      expect(await page.evaluate(() => JSON.stringify(localStorage))).toEqual(beforeReplay)
      await page.reload()
      await ready(page)
      await expect(page.locator('#setup')).toHaveAccessibleName(
        /镜湖山地赛道，反向，5 圈，0 名 AI，雪天/,
      )
      await page.click('#cup')
      await expect(page.locator('#cup-level')).toHaveValue('easy')
      await expect(page.locator('#cup-solo')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('#series-rookie')).toContainText('1/3')
      await page.click('[data-cmd=cup-confirm]')
      await page.click('[data-cmd=cup-back]')
      await page.click('[data-cmd=cup-enter]')
      await page.keyboard.press('Escape')
      await page.click('dialog [data-cmd=start]')
    } else if (stage === 2) await page.click('[data-cmd=cup-next]')
    else {
      await expect(score).toContainText('历届最佳')
      await page.click('[data-cmd=cup-home]')
    }
  }
  await expect(page.locator('#series-rookie')).toContainText('最佳')
  await page.keyboard.press('Escape')
  await ready(page)
  await expect(page.locator('#duel')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#setup')).toHaveAccessibleName(/镜湖山地赛道，反向，5 圈/)
  expect(await savedGrid(page)).toEqual(before)
  expect(faults).toEqual([])
})

test.describe('touch cup', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('all series can be reached in portrait and landscape and a split event can be abandoned safely', async ({
    page,
  }) => {
    test.setTimeout(60000)
    await page.goto('/')
    await ready(page)
    await page.tap('#trial')
    await page.tap('#cup')
    await page.tap('#cup-duel')
    const cards = page.locator('.cup-cards button')
    await expect(cards).toHaveCount(4)
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
      [568, 320],
    ]) {
      await page.setViewportSize({ width, height })
      await page.tap('#series-alpine')
      await expect(page.locator('.cup-stage.current')).toContainText('星港滨海赛道')
      await expect(page.locator('.cup-stage')).toHaveCount(3)
      await expect(page.locator('[data-cmd=cup-enter]')).toBeInViewport({ ratio: 0.95 })
      expect(
        await page.locator('dialog').evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThan(2)
    }
    await page.tap('#series-world')
    await page.tap('#series-extreme')
    await expect(page.locator('.cup-stages')).toContainText('纽博格林')
    await page.tap('#series-rookie')
    await page.tap('[data-cmd=cup-enter]')
    await expect(page.locator('body')).toHaveAttribute('data-mode', 'duel')
    await expect(page.locator('#panel-1')).toBeVisible()
    await page.tap('#pause')
    await page.tap('[data-cmd=grid]')
    await expect(page.locator('#trial')).toHaveAttribute('aria-pressed', 'true')
    await page.tap('#cup')
    await expect(page.locator('#series-rookie')).toContainText('0/3')
    await page.tap('[data-cmd=cup-confirm]')
    await page.tap('[data-cmd=cup-reset]')
    await expect(page.locator('#setup')).toContainText('第 1/3 站')
  })
})
