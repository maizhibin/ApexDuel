import { expect, type Page, test } from '@playwright/test'
import { menuSample } from '../src/game/engine-samples.ts'

type AudioProbe = { contexts: AudioContext[]; shots: number[]; loops: number; live: number }
const readAudio = (page: Page) =>
  page.evaluate(() => {
    const { contexts, shots, loops, live } = Reflect.get(window, 'probe') as AudioProbe
    return { states: contexts.map((ctx) => ctx.state), shots, loops, live }
  })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
  })
})

test('guide, choices and start share a lazy audio session with no engine during menus', async ({
  page,
}) => {
  test.slow()
  await page.addInitScript(() => {
    const probe: AudioProbe = { contexts: [], shots: [], loops: 0, live: 0 }
    Object.assign(window, { probe })
    window.AudioContext = new Proxy(AudioContext, {
      construct(target, args) {
        const ctx = Reflect.construct(target, args)
        probe.contexts.push(ctx)
        return ctx
      },
    })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop) {
        probe.loops++
        probe.live++
        this.addEventListener('ended', () => probe.live--)
      } else if (this.buffer) probe.shots.push(this.buffer.length)
      start.apply(this, args)
    }
  })
  await page.goto('/')
  await page.waitForSelector('#brief-next')
  expect(await readAudio(page)).toEqual({ states: [], shots: [], loops: 0, live: 0 })
  await page.click('#brief-sound')
  await expect(page.locator('#brief-sound')).toHaveAccessibleName('开启声音')
  await page.click('#brief-next')
  await page.reload()
  await expect(page.locator('#brief-sound')).toHaveAccessibleName('开启声音')
  await page.click('#brief-next')
  expect((await readAudio(page)).states).toEqual([])
  await page.click('#brief-sound')
  const shots = [menuSample('confirm').length]
  await expect.poll(() => readAudio(page)).toEqual({ states: ['suspended'], shots, loops: 0, live: 0 })
  for (const [target, name] of [
    ['#brief-prev', 'back'],
    ['#brief-next', 'forward'],
    ['[data-device="pad"]', 'select'],
    ['#brief-opt', 'tick'],
    ['#brief-skip', 'back'],
    ['#next-item', 'select'],
    ['#track-next', 'forward'],
    ['#car-tune', 'forward'],
    ['#garage-options [type="submit"]', 'confirm'],
  ] as const) {
    await page.click(target)
    shots.push(menuSample(name).length)
    await expect.poll(async () => (await readAudio(page)).shots).toEqual(shots)
  }
  await expect.poll(async () => (await readAudio(page)).states).toEqual(['suspended'])
  expect((await readAudio(page)).loops).toBe(0)
  await page.click('#car-start')
  await expect.poll(async () => (await readAudio(page)).loops).toBeGreaterThan(0)
  await expect.poll(async () => (await readAudio(page)).shots).toContain(menuSample('start').length)
  await page.click('#sound')
  await page.keyboard.press('Escape')
  await expect(page.locator('#sound')).toHaveAccessibleName('开启声音')
  await expect.poll(async () => (await readAudio(page)).states).toEqual(['suspended'])
  const silent = await readAudio(page)
  await page.click('#dialog [data-cmd="help"]')
  await page.click('#review-briefing')
  await expect(page.locator('#brief-sound')).toHaveAccessibleName('开启声音')
  await page.click('#brief-next')
  expect(await readAudio(page)).toEqual(silent)
  expect(silent.live).toBe(0)

  await page.click('#brief-sound')
  const before = silent.shots.length + 1
  await expect.poll(async () => (await readAudio(page)).shots.length).toBe(before)
  await page.evaluate(() => {
    const devices = document.querySelectorAll<HTMLButtonElement>('[data-device]')
    for (let i = 0; i < 40; i++) devices[i % devices.length].click()
  })
  // An idle context may still be waking. Wait for playback to start
  // before checking how many taps actually sounded by the next idle.
  await expect.poll(async () => (await readAudio(page)).shots.length).toBeGreaterThan(before)
  await expect.poll(async () => (await readAudio(page)).states).toEqual(['suspended'])
  const burst = (await readAudio(page)).shots.slice(before)
  expect(burst.length).toBeLessThan(40)
  expect(new Set(burst)).toEqual(new Set([menuSample('select').length]))

  await page.click('#brief-skip')
  await page.click('#dialog[data-mode="help"] .action[data-cmd="close"]')
  await page.click('#dialog[data-mode="pause"] .action[data-cmd="close"]')
  await expect.poll(async () => (await readAudio(page)).live).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await readAudio(page)).live).toBe(0)
  await expect.poll(async () => (await readAudio(page)).states).toEqual(['suspended'])
})

test('failed audio startup and disabled storage never block keyboard, settings or start', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Disabled')
      },
    })
    window.AudioContext = new Proxy(AudioContext, {
      construct() {
        throw new Error('Unavailable')
      },
    })
  })
  await page.goto('/')
  await page.click('#brief-sound')
  await page.click('#brief-sound')
  await page.keyboard.press('Escape')
  await page.click('#event-options')
  await page.click('form [type="submit"]')
  await page.click('#track-next')
  await page.click('#car-start')
  await expect(page.locator('body')).toHaveAttribute('data-status', /countdown|racing/)
  expect(errors).toEqual([])
})

test('switches leave one current scene and reduced motion keeps all controls immediate', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.click('#brief-next')
  await page.click('#brief-next')
  const layers = await page.evaluate(() => {
    const elements = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-line]'))
    return [...elements, ...elements].map((button) => {
      button.click()
      return document.querySelectorAll('.scene-out').length
    })
  })
  expect(Math.max(...layers)).toBe(1)
  await expect(page.locator('#brief-art')).toHaveAttribute('data-scene', 'red')
  await expect(page.locator('.scene-out')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.click('#brief-prev')
  await page.click('#brief-skip')
  await page.click('#next-item')
  await expect(page.locator('.scene-out')).toHaveCount(0)
  await expect(page.locator('#stage-art')).toHaveAttribute('data-scene', '1')
  await page.click('#track-next')
  const bar = page.locator('.vehicle-bars b').first()
  expect(await bar.evaluate((n) => getComputedStyle(n).transitionDuration)).toEqual('0s')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(bar).toHaveCSS('transition-duration', '0.2s')
  const initial = await bar.getAttribute('style')
  await page.click('#next-item')
  await expect(bar).not.toHaveAttribute('style', initial ?? '')
  await page.keyboard.press('ArrowLeft')
  await expect(bar).toHaveCSS('transition-duration', '0s')
  await expect(bar).toHaveAttribute('style', initial ?? '')
})

test('a cold grid can be interrupted, counts down from three and skips the card on return', async ({
  page,
}) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.click('#brief-sound')
  await page.click('#brief-skip')
  await page.click('[data-track="1"]')
  await page.click('[data-reverse="true"]')
  await page.click('#track-next')
  await page.click('[data-car="amg"]')
  const start = (cancel: boolean) =>
    page.evaluate((interrupt) => {
      document.querySelector<HTMLButtonElement>('#car-start')?.click()
      const card = document.getElementById('grid-intro')
      const summary = card?.textContent
      if (card && getComputedStyle(card, '::after').animationName !== 'none')
        throw new Error('Animated grid in reduced motion')
      if (interrupt) document.querySelector<HTMLButtonElement>('#pause')?.click()
      return summary
    }, cancel)
  const first = await start(true)
  expect(first).toContain('飞翼高速环道 · 反向')
  expect(first).toContain('P1 · 奔驰 AMG')
  expect(first).toContain('P2 · 兰博基尼')
  await expect(page.locator('#grid-intro')).toHaveCount(0)
  await expect(page.locator('#dialog[open]')).toHaveAttribute('data-mode', 'pause')
  await page.click('[data-cmd=grid]')
  // ResizeObserver can already paint the old circuit behind Pause.
  // Select a different circuit to guarantee another uncached start.
  await page.click('#car-back')
  await page.click('[data-track="2"]')
  await page.click('#track-next')
  expect(await start(false)).toContain('银杉挑战赛道')
  await expect(page.locator('#grid-intro')).toHaveCount(0)
  await expect(page.locator('#count')).toHaveText('3')
  await page.click('#pause')
  await page.click('[data-cmd=grid]')
  await page.waitForSelector('#car-start')
  expect(await start(false)).toBeUndefined()
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing')
})
