import { expect, type Page, test } from '@playwright/test'
import { trialMedals } from '../src/game/medals.ts'
import { keyboardLap } from './drive-lap.ts'
import { openGrid } from './navigation.ts'

const ready = (page: Page) => openGrid(page)
async function ticks(page: Page, frames: number) {
  for (let i = 0; i < frames; i++) await page.clock.fastForward(250)
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

test('a standing start becomes a flying lap with a new ghost and both records survive reload', async ({
  page,
}) => {
  test.setTimeout(105000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.setViewportSize({ width: 960, height: 540 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 3))
  await page.goto('/')
  await ready(page)
  await page.click('#solo')
  await page.click('#setup')
  await page.click('label:has([name=layout][value="1"])')
  await page.click('label:has([name=laps][value="5"])')
  await page.click('label:has([name=opponents][value="5"])')
  await page.click('#options .action')
  await page.click('#trial')
  await expect(page.locator('#start')).toHaveAccessibleName('开始计时')
  await page.click('#ai-settings')
  await expect(page.locator('#modal-title')).toHaveText('我的纪录')
  await expect(page.locator('.trial-time time')).toHaveText('--:--.---')
  await expect(page.locator('.trial-medals time')).toHaveCount(3)
  const gold = await page.locator('.trial-medals [data-medal="gold"] time').innerText()
  await page.click('dialog .action')
  await page.click('#start')
  const driver = keyboardLap(page, 'trial')
  await driver.driveUntil(() => driver.race.elapsed >= 2)
  await expect(page.locator('#trial-timing')).toContainText('首圈建档')
  await expect(page.locator('#trial-timing .hud-medal')).toHaveText(`金牌${gold}`)
  await expect(page.locator('#map circle')).toHaveCount(1)
  await expect(page.locator('#order')).toBeHidden()
  const lap = page.locator('#panel-0 .current')
  await expect(page.locator('#panel-0 .total')).toHaveText('∞')
  // The reference lap changes with the banking. Cross each medal
  // deadline on the standing lap before the flying lap resets the HUD.
  const { targets } = trialMedals(driver.race.circuit, driver.race.rules)
  await driver.driveUntil(() => driver.race.elapsed > targets[0].ms / 1000)
  await expect(page.locator('.hud-medal')).toHaveAttribute('data-medal', 'silver')
  await driver.driveUntil(() => driver.race.elapsed > targets[1].ms / 1000)
  await expect(page.locator('.hud-medal')).toHaveAttribute('data-medal', 'bronze')
  await driver.driveUntil(() => driver.race.trial?.completed === 1)
  await expect(lap).toHaveText('2')
  await expect(page.locator('.hud-medal')).toHaveAttribute('data-medal', 'gold')
  await expect(page.locator('#ghost-dot')).toBeVisible()
  const standing = await page.locator('.best-time').innerText()
  expect(standing).toMatch(/^00:4/)
  await expect(page.locator('#panel-0 .clock time')).toHaveText(/^00:0[01]/)
  expect(Number(await page.locator('#panel-0 .speed').textContent())).toBeGreaterThan(90)
  await driver.driveUntil(() => driver.race.trial?.completed === 2)
  await expect(lap).toHaveText('3')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing')
  await driver.release()
  await page.keyboard.press('Escape')
  await page.selectOption('[name=ghost-mode]', 'sector')
  await page.click('[data-cmd=end-trial]')
  await expect(page.locator('.lap-winner')).toContainText('第 2 圈 / 共 2 圈')
  await expect(page.locator('.split-report small')).toHaveText([/L2/, /L2/, /L1/])
  await expect(page.locator('#modal-title')).toHaveText('刷新个人纪录')
  await expect(page.locator('.split-report strong')).toHaveCount(3)
  await expect(page.locator('.medal-progress')).toContainText('最快圈银牌')
  const gap = await page.locator('.medal-progress span').innerText()
  const best = await page.locator('.trial-time time').innerText()
  expect(best).toMatch(/^\d\d:\d\d\.\d{3}$/)
  expect(best < standing).toBe(true)
  await page.reload()
  await ready(page)
  await expect(page.locator('#trial')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#ai-settings')).toContainText(best)
  await page.click('#ai-settings')
  await expect(page.locator('.medal-progress')).toContainText('已获银牌')
  await expect(page.locator('.medal-progress span')).toHaveText(gap)
  await expect(page.locator('[name=ghost-mode]')).toHaveValue('sector')
  await page.selectOption('[name=ghost-mode]', 'lap')
  await page.click('dialog .action')
  await page.click('#start')
  await ticks(page, 15)
  await page.keyboard.down('ArrowUp')
  await ticks(page, 14)
  await expect(page.locator('#ghost-dot')).toBeVisible()
  await expect(page.locator('#trial-timing .best-time')).toHaveText(best)
  await expect(page.locator('#trial-timing .hud-medal')).toHaveText(`金牌${gold}`)
  await expect(page.locator('.delta.behind')).toContainText(/\+\d+\.\d{3}/)
  await page.keyboard.press('g')
  await ticks(page, 1)
  await expect(page.locator('#ghost-dot')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#ghost-option')).not.toBeChecked()
  await page.locator('#ghost-option').check()
  await page.keyboard.press('Escape')
  await ticks(page, 2)
  await expect(page.locator('#ghost-dot')).toBeVisible()
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('Escape')
  await page.click('[data-cmd=grid]')
  await page.click('#setup')
  await page.click('label:has([name=direction][value=reverse])')
  await page.click('#options .action')
  await expect(page.locator('#ai-settings')).toContainText('我的纪录')
  await page.click('#solo')
  await expect(page.locator('#setup')).toHaveAccessibleName(/飞翼高速环道，反向，5 圈，5 名 AI/)
  expect(errors).toEqual([])
})

test.describe('touch time trial', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })
  test('older manual times show medals on small screens without rewriting stored laps', async ({
    page,
  }) => {
    const saved = JSON.stringify([
      {
        key: '极光冰湾赛道|F|m4|clear|night|no-abs|no-tcs|manual',
        time: 116.163,
        clean: true,
        speed: 261,
        splits: [38, 81, 116.163],
      },
    ])
    await page.addInitScript((record) => {
      const setup = {
        tyre: 'auto',
        lamps: 'auto',
        abs: false,
        tcs: false,
        manual: true,
        maximum: 0,
        minimum: 0,
        lock: 32,
      }
      localStorage.setItem(
        'apex.garage.v1',
        JSON.stringify({ mode: 'trial', circuit: '极光冰湾赛道', time: 'night', setup: [setup] }),
      )
      localStorage.setItem('apex.trials.v1', record)
    }, saved)
    await page.setViewportSize({ width: 320, height: 480 })
    await page.goto('/')
    await ready(page)
    await page.tap('#ai-settings')
    await expect(page.locator('.medal-progress')).toContainText('已获银牌')
    await expect(page.locator('.trial-aids')).toContainText('MT')
    const dialog = page.locator('dialog[open]')
    for (const size of [
      { width: 320, height: 480 },
      { width: 568, height: 320 },
    ]) {
      await page.setViewportSize(size)
      await expect
        .poll(() =>
          dialog.evaluate((d) => [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight]),
        )
        .toEqual([0, 0])
      await expect(page.locator('dialog .action')).toBeInViewport()
    }
    await page.tap('dialog .action')
    expect(await page.evaluate(() => localStorage.getItem('apex.trials.v1'))).toBe(saved)
  })

  test('route, direction and ghost controls work with touch in both orientations', async ({ page }) => {
    test.setTimeout(55000)
    await page.goto('/')
    await ready(page)
    await page.tap('#trial')
    await page.tap('#setup')
    await expect(page.locator('#laps-field')).toHaveCount(0)
    await expect(page.locator('#ghost-option')).toBeChecked()
    await page.tap('#ghost-option')
    await page.tap('[data-cmd=ring]')
    await page.tap('label:has([name=direction][value=reverse])')
    await page.tap('#options .action')
    await page.setViewportSize({ width: 375, height: 667 })
    await page.reload()
    await ready(page)
    await expect(page.locator('#setup')).toHaveAccessibleName(/纽博格林北环，反向，单圈计时/)
    await page.tap('#ai-settings')
    await expect(page.locator('#ghost-option')).not.toBeChecked()
    await page.tap('dialog .action')
    await page.tap('#start')
    await expect(page.locator('#trial-timing')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('.p1 .joystick')).toBeVisible()
    await page.tap('#pause')
    await page.tap('#ghost-option')
    await page.tap('[data-cmd=grid]')
    await page.tap('#setup')
    await expect(page.locator('#ghost-option')).toBeChecked()
  })
})

test('a prior gold never hides the live gold, silver and bronze cutoffs', async ({ page }) => {
  test.setTimeout(85000)
  await page.addInitScript(() => {
    localStorage.setItem('apex.garage.v1', JSON.stringify({ mode: 'trial', circuit: '飞翼高速环道' }))
    localStorage.setItem(
      'apex.trials.v1',
      JSON.stringify([
        { key: '飞翼高速环道|F|m4|clear|day', time: 28, speed: 300, splits: [10, 20, 28], clean: true },
      ]),
    )
  })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 3))
  await page.goto('/')
  await ready(page)
  await page.click('#ai-settings')
  await expect(page.locator('.medal-progress')).toContainText('已获金牌')
  const marks = await page.locator('.trial-medals time').allTextContents()
  await page.click('dialog .action')
  await page.click('#start')
  await ticks(page, 18)
  const target = page.locator('.hud-medal')
  for (const [i, id] of ['gold', 'silver', 'bronze'].entries()) {
    await expect(target).toHaveAttribute('data-medal', id)
    await expect(target.locator('time')).toHaveText(marks[i])
    for (let n = 0; n < 40 && (await target.getAttribute('data-medal')) === id; n++) await ticks(page, 4)
  }
  await expect(target).toHaveAttribute('data-medal', 'none')
  await expect(page.locator('#trial-timing .best-time')).toHaveText('00:28.000')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing')
})

test('ending a session mid-lap keeps only the sectors actually driven', async ({ page }) => {
  test.setTimeout(50000)
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 3))
  await page.goto(`/?lang=en#race/1/${encodeURIComponent('飞翼高速环道')}/forward/clear/day/trial/1`)
  await page.click('#apply-race')
  await page.click('#start')
  const driver = keyboardLap(page, 'trial')
  await driver.driveUntil(() => driver.race.elapsed >= 20)
  await driver.release()
  await page.keyboard.press('Escape')
  await page.click('[data-cmd=end-trial]')
  await expect(page.locator('#modal-title')).toHaveText('Sector times')
  await expect(page.locator('.trial-time time')).toHaveText('--:--.---')
  const s1 = await page.locator('.split-report strong').first().innerText()
  expect(s1).toMatch(/^00:1/)
  await expect(page.locator('.split-report strong')).toHaveText([s1, '—', '—'])
  await page.reload()
  await ready(page)
  await page.click('#ai-settings')
  await expect(page.locator('.trial-time time')).toHaveText('--:--.---')
  await expect(page.locator('.split-report strong')).toHaveText([s1, '—', '—'])
  await page.selectOption('[name=ghost-mode]', 'sector')
  await page.click('dialog .action')
  await page.click('#start')
  await ticks(page, 16)
  await expect(page.locator('#ghost-dot')).toBeVisible()
  await expect(page.locator('.hud-medal')).toHaveAttribute('data-medal', 'gold')
})
