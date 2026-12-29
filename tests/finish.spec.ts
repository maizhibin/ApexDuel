import { expect, type Page, test } from '@playwright/test'
import { circuits } from '../src/game/circuit.ts'
import { formatTime, makeRace, standings } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { keyboardRace } from './drive-lap.ts'

const track = circuits[1]
const tick = (page: Page, ms: number) => page.clock.fastForward(ms)

async function grid(page: Page, mode: 'duel' | 'solo', parked = false) {
  test.setTimeout(120000)
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  const difficulty = parked ? 'hard' : 'easy'
  await page.goto(
    `/?lang=${parked ? 'en' : 'zh-CN'}#race/1/${encodeURIComponent(track.name)}/forward/clear/dusk/${mode}/1/${mode === 'duel' ? 4 : 5}/${difficulty}`,
  )
  await page.click('#apply-race')
  await page.click('#start')
  const race = makeRace(track, 1, {
    ...defaults,
    mode,
    time: 'dusk',
    difficulty,
    opponents: 5,
    duelOpponents: 4,
  })
  // Stay on the banking and leave a live field for the broadcast.
  // P2 has the shorter inside lane, so give P1 a small pace advantage.
  return keyboardRace(page, race, mode === 'solo' ? 48 : [46, 43])
}

test('P1 watches a live field through slow motion, pause, run-out and an early all-in finish', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1100, height: 680 })
  const lap = await grid(page, 'solo')
  const { race } = lap
  const winner = race.cars[0]
  await lap.driveUntil(() => winner.finish !== null)
  expect(race.firstFinish).toBe(winner.finish)
  const line = winner.finish as number
  const card = page.locator('.finish-card')
  const timer = card.getByRole('timer')
  await expect(timer).toHaveText(/^(30\.0|29\.9)$/)
  await expect(page.locator('#dialog')).not.toBeVisible()
  await expect(page.locator('#skip-finish')).toBeVisible()
  const rows = card.locator('tbody tr')
  await expect(rows).toHaveCount(6)
  const snapshot = async () => {
    const labels = await rows.evaluateAll((nodes) =>
      nodes.map((node) => [
        node.getAttribute('data-driver'),
        ...Array.from(node.querySelectorAll('td'), (el) => el.textContent),
      ]),
    )
    expect(labels.map((row) => Number(row[0]))).toEqual(standings(race).map((car) => car.id))
    expect(labels[0]).toEqual(['0', formatTime(line), '—', '完赛'])
    return labels
  }
  const launch = await snapshot()
  await lap.driveUntil(() => race.elapsed >= line + 1.6)
  await expect(page.locator('.finish-caption span')).toHaveText('0.1×')
  const later = await snapshot()
  for (const [id, time, gap, left] of launch.slice(1)) {
    const updated = later.find((row) => row[0] === id)
    expect(updated?.[1]).not.toBe(time)
    expect(updated?.[2]).toMatch(/^\+\d/)
    expect(updated?.[2]).not.toBe(gap)
    expect(Number.parseInt(updated?.[3] ?? '', 10)).toBeLessThan(Number.parseInt(left ?? '', 10))
  }
  const frozen = await timer.innerText()
  await page.keyboard.press('Escape')
  await tick(page, 5000)
  expect(await timer.innerText()).toBe(frozen)
  await page.click('[data-cmd=close]')
  await lap.driveUntil(() => race.elapsed > line + 4.3)
  await expect(page.locator('.finish-caption em')).toHaveText('直播')
  await expect(page.locator('.finish-caption b')).toContainText('AI')
  await lap.driveUntil(() => race.cars.filter((c) => c.finish !== null).length >= 2)
  await expect(card.locator('.in')).toHaveCount(race.cars.filter((c) => c.finish !== null).length)
  await lap.driveUntil(() => race.phase === 'finished')
  await lap.release()
  expect(race.ending).toBe('all')
  const results = page.locator('#dialog[data-mode=result]')
  await expect(results.locator('.finish-status')).toContainText('全员完赛 · 6/6')
  await expect(results.locator('tbody td:first-of-type')).toHaveText(
    standings(race).map((car) => formatTime(car.finish as number)),
  )
  const final = await results.innerText()
  await tick(page, 5000)
  expect(await results.innerText()).toBe(final)
  await page.click('#dialog [data-cmd=start]')
  await expect(page.locator('body')).not.toHaveAttribute('data-finish', /.+/)
  await expect(card).toBeHidden()
  expect(errors).toEqual([])
})

test('a split camera leaves P2 racing and Enter can only close the remaining AI once both players are in', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 540 })
  const lap = await grid(page, 'duel')
  const [a, b] = lap.race.cars
  await lap.driveUntil(() => a.finish !== null)
  expect(b.finish).toBeNull()
  const body = page.locator('body')
  await expect(body).toHaveAttribute('data-finish', 'left')
  await expect(page.locator('#panel-0')).toBeHidden()
  await expect(page.locator('#panel-1')).toBeVisible()
  await expect(page.locator('#panel-1 .close-clock')).toContainText('距离关门')
  await expect(page.locator('#skip-finish')).toBeHidden()
  await page.keyboard.press('Enter')
  await expect(page.locator('#dialog')).toBeHidden()
  await lap.driveUntil(() => b.finish !== null)
  await lap.release()
  await expect(body).toHaveAttribute('data-finish', 'full')
  await expect(page.locator('#skip-finish')).toBeVisible()
  await page.keyboard.down('Enter')
  // The results action receives focus. Key-repeat from the skip must not start a rematch.
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(body).toHaveAttribute('data-status', 'finished')
  await expect(page.locator('.finish-status')).toContainText('提前结算 · 2/6')
  await expect(page.locator('.results small')).toHaveCount(4)
  await expect(page.locator('.results .result-gap').last()).toHaveText(/还差 \d+ m/)
  await expect(page.locator('.results td:first-of-type').first()).toHaveText(
    formatTime(a.finish as number),
  )
})

test('an AI victory times out a parked driver, preserves the crossing shortcut and allows an explicit early end', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await grid(page, 'solo', true)
  const clock = page.locator('.p1 .close-clock')
  const tower = page.locator('#order')
  const wait = async () => {
    for (let i = 0; i < 220 && !(await clock.isVisible()); i++) await tick(page, 250)
    await expect(clock).toHaveText(/^Time left (29\.\d|30\.0) s$/)
  }
  await wait()
  await expect(page.locator('#skip-finish')).toBeHidden()
  const winner = await tower.locator('span').first().innerText()
  const time = await tower.locator('em').first().innerText()
  expect(winner).toMatch(/^AI \d$/)
  expect(time).toMatch(/^\d{2}:\d{2}\.\d{3}$/)
  for (let i = 0; i < 119; i++) await tick(page, 250)
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing')
  await tick(page, 250)
  const status = page.locator('#dialog .finish-status')
  await expect(status).toContainText('Time limit reached · 5/6')
  await expect(page.locator('#modal-title')).toHaveText('Did not finish')
  await expect(page.locator('.results td').first()).toHaveText(time)
  await expect(page.locator('.results tr').last()).toContainText('DNF')
  await page.click('.replay-launch')
  await page.selectOption('#replay-driver', winner.slice(-1))
  await expect(page.locator('#replay-finish')).toBeVisible()
  await page.click('#replay-finish')
  await tick(page, 20)
  const position = Number(await page.locator('#replay-seek').inputValue())
  expect(position).toBeCloseTo(1, 1)
  await page.click('#replay-close')
  await expect(status).toContainText('Time limit reached')
  await page.click('[data-cmd=start]')
  await wait()
  await page.keyboard.press('Escape')
  await page.click('[data-cmd=skip-finish]')
  await expect(status).toContainText('Ended early')
})

test.describe('touch finish', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 }, reducedMotion: 'reduce' })
  test('the driver can tap through the wait on a compact screen without a forced pan', async ({
    page,
  }) => {
    const lap = await grid(page, 'solo')
    await lap.driveUntil(() => lap.race.cars[0].finish !== null)
    await lap.release()
    await expect(page.locator('.finish-caption span')).toBeEmpty()
    const skip = page.locator('#skip-finish')
    await expect(skip).toBeInViewport({ ratio: 1 })
    await skip.tap()
    await expect(page.locator('.finish-status')).toContainText('提前结算 · 1/6')
    await expect(page.locator('.results small')).toHaveCount(5)
    for (const [width, height] of [
      [844, 390],
      [724, 270],
      [568, 268],
      [500, 320],
      [1024, 1366],
      [568, 320],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height })
      await tick(page, 50)
      await expect(page.locator('#dialog [data-cmd=start]')).toBeInViewport({ ratio: 0.98 })
      const overflow = await page.locator('#dialog').evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(overflow).toBeLessThanOrEqual(1)
    }
  })
})
