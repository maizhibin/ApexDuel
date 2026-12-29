import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'

const briefing = (page: Page) => page.locator('#dialog[open][data-mode=briefing]')
const ready = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-screen', 'tracks', { timeout: 20000 })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

test('every normal visit shows the guide until the player opts out, including after finishing it', async ({
  page,
}) => {
  test.slow()
  const guide = briefing(page)
  const skip = guide.getByRole('button', { name: '跳过引导' })
  const off = guide.getByRole('checkbox', { name: '下次不再显示' })
  await page.goto('/')
  await ready(page)
  await expect(guide).toBeVisible()
  await expect(off).not.toBeChecked()
  await skip.click()
  await expect(guide).toBeHidden()
  await page.click('#track-next')
  await page.click('#car-back')
  await ready(page)
  await expect(guide).toBeHidden()
  await page.reload()
  await ready(page)
  await expect(guide).toBeVisible()
  for (const step of [1, 2, 3]) {
    await expect(page.locator('#briefing')).toHaveAttribute('data-step', String(step))
    await page.keyboard.press('Enter')
  }
  await expect(guide).toBeHidden()
  await expect(page.locator('#track-next')).toBeFocused()
  await page.reload()
  await ready(page)
  await off.check()
  await skip.click()
  await page.reload()
  await ready(page)
  await expect(guide).toBeHidden()
  await page.click('#help')
  await page.getByRole('button', { name: '新手引导' }).click()
  await expect(off).toBeChecked()
  await off.uncheck()
  await page.keyboard.press('Escape')
  await expect(page.locator('#dialog')).toHaveAttribute('data-mode', 'help')
  await page.keyboard.press('Escape')
  await page.reload()
  await ready(page)
  await expect(guide).toBeVisible()
})

test('guide art stays visible if the full-size images cannot load', async ({ page }) => {
  // Keep input live even when a new slide's WebP fails or arrives after the transition.
  await page.route(/\/(?:assets|art)\/briefing[^/]*\.webp(?:\?.*)?$/, (route) => route.abort())
  await page.goto('/')
  const art = page.locator('#brief-art')
  const previews = new Set<string>()
  async function checkScene(name: string) {
    await expect(art).toHaveAttribute('data-scene', name)
    const source = await art.evaluate(async (node) => {
      const layers = getComputedStyle(node, '::before').backgroundImage
      const preview = Array.from(layers.matchAll(/url\("([^"]+)"\)/g))[1]?.[1]
      if (!preview) return ''
      const image = new Image()
      image.src = preview
      await image.decode()
      return image.naturalWidth ? image.src : ''
    })
    expect(source.length).toBeGreaterThan(0)
    previews.add(source)
  }
  await checkScene('welcome')
  await page.click('#brief-next')
  await checkScene('cockpit')
  await page.click('#brief-next')
  for (const color of ['green', 'yellow', 'red']) {
    await page.click(`[data-line="${color}"]`)
    await checkScene(color)
  }
  expect(previews.size).toBe(5)
  await page.click('#brief-next')
  await expect(page.locator('#track-next')).toBeVisible()
})

test('interactive examples and held keys cannot change a driver, the racing line or a track', async ({
  page,
}) => {
  await page.goto('/?lang=en')
  await ready(page)
  const guide = briefing(page)
  await expect(guide).toHaveAccessibleName('Quick start')
  const stored = () => page.evaluate(() => JSON.stringify(localStorage))
  const original = await stored()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(guide.locator('h2')).toHaveText('Take control')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowRight')
  await expect(guide.locator('.held')).toHaveText(['→', 'W'])
  await page.keyboard.up('w')
  await page.keyboard.up('ArrowRight')
  await expect(guide.locator('.held')).toHaveCount(0)
  await guide.getByRole('button', { name: 'Gamepad' }).click()
  await expect(guide.locator('table')).toContainText('RT')
  await page.click('#brief-next')
  await expect(guide.locator('.brief-hint')).toContainText('RB')
  for (const line of ['green', 'yellow', 'red']) {
    const option = guide.locator(`[data-line=${line}]`)
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed', 'true')
    await expect
      .poll(() =>
        guide.locator('#brief-art').evaluate((n) => getComputedStyle(n, '::before').backgroundImage),
      )
      .toContain(`briefing-${line}`)
  }
  await page.click('#brief-prev')
  await expect(guide.locator('[data-device=pad]')).toHaveAttribute('aria-pressed', 'true')
  for (const key of ['l', 'c', 'i', 'h']) await page.keyboard.press(key)
  await page.keyboard.press('Escape')
  await expect(guide).toBeHidden()
  expect(await stored()).toBe(original)
  await expect(page.locator('#track-next')).toBeFocused()
  await expect(page.locator('[data-track="0"]')).toHaveAttribute('aria-pressed', 'true')
})

test('a paused race still waits for Resume after a visit through How to play', async ({ page }) => {
  await page.goto('/')
  await page.click('#brief-skip')
  await page.click('#grid-preview')
  await page.click('#start')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 15000 })
  await page.keyboard.press('Escape')
  await page.click('[data-cmd=help]')
  await page.click('#review-briefing')
  await expect(briefing(page)).toBeVisible()
  await expect(page.locator('#brief-language')).toHaveCount(0)
  const clock = page.locator('#panel-0 time').first()
  const atPause = await clock.textContent()
  for (let step = 0; step < 3; step++) await page.click('#brief-next')
  await expect(page.locator('#review-briefing')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveAttribute('data-mode', 'pause')
  expect(await clock.textContent()).toBe(atPause)
  await page.keyboard.press('Escape')
  await expect(page.locator('#dialog')).toBeHidden()
  await expect(clock).not.toHaveText(atPause ?? '')
})

test('explicit destinations still open even when the guide is enabled', async ({ page }) => {
  await page.goto('/#today/trial')
  await expect(page.locator('#apply-race')).toBeVisible({ timeout: 20000 })
  await expect(briefing(page)).toBeHidden()
  await page.reload()
  await expect(briefing(page)).toBeVisible({ timeout: 20000 })
  await page.evaluate(() => {
    location.hash = 'today/trial'
  })
  await expect(page.locator('#apply-race')).toBeVisible()
  await expect(briefing(page)).toBeHidden()
  await page.goto('/?lang=en#city/hangzhou')
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'grid', { timeout: 20000 })
  await expect(page.locator('#dialog')).toBeHidden()
})

test('the offline guide still works when preferences cannot be read or written', async ({ page }) => {
  test.slow()
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError')
      },
    }),
  )
  await page.route(/^https?:/, (r) => r.abort())
  await page.goto(pathToFileURL(resolve('dist/APEX-DUEL.html')).href)
  await ready(page)
  await page.click('#brief-opt')
  await expect(page.locator('#brief-opt')).not.toBeChecked()
  await expect(page.locator('#brief-note')).toContainText('无法保存')
  await page.click('#brief-language')
  await expect(briefing(page)).toHaveAccessibleName('Quick start', { timeout: 20000 })
  for (let i = 0; i < 3; i++) {
    expect(
      await page
        .locator('#brief-art')
        .evaluate((n) =>
          getComputedStyle(n, '::before').backgroundImage.startsWith('url("data:image/webp'),
        ),
    ).toBe(true)
    await page.click('#brief-next')
  }
  await expect(briefing(page)).toBeHidden()
  await page.click('#track-next')
  await expect(page.locator('#car-start')).toBeVisible()
})

test.describe('touch onboarding', () => {
  test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  for (const lang of ['zh-CN', 'en']) {
    test(`${lang} keeps the actions within reach in portrait and landscape`, async ({ page }) => {
      test.slow()
      await page.goto(`/?lang=${lang}`)
      await ready(page)
      const guide = briefing(page)
      await expect(guide).toBeVisible()
      for (let step = 1; step <= 3; step++) {
        await expect(page.locator('#briefing')).toHaveAttribute('data-step', String(step))
        if (step === 2)
          await expect(guide.locator('[data-device=touch]')).toHaveAttribute('aria-pressed', 'true')
        for (const [width, height] of [
          [320, 568],
          [568, 320],
          [667, 375],
          [844, 390],
          [390, 844],
          [768, 1024],
          [1024, 768],
        ]) {
          await page.setViewportSize({ width, height })
          const fits = () =>
            guide.evaluate((d) => {
              const problems: string[] = []
              if (d.scrollHeight > d.clientHeight + 1 || d.scrollWidth > d.clientWidth + 1)
                problems.push(`scroll ${d.scrollWidth}×${d.scrollHeight}`)
              for (const n of d.querySelectorAll('button:not([hidden]),input')) {
                const b = n.getBoundingClientRect()
                const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
                if (
                  b.left < 0 ||
                  b.top < 0 ||
                  b.right > innerWidth + 1 ||
                  b.bottom > innerHeight + 1 ||
                  !n.contains(hit)
                )
                  problems.push(n.id || n.textContent || '?')
              }
              return problems
            })
          await expect.poll(fits, { message: `Step ${step} at ${width}×${height}` }).toEqual([])
        }
        if (step === 2) {
          await guide.locator('[data-device=keyboard]').tap()
          await expect(guide.locator('table')).toContainText('P2')
          await guide.locator('[data-device=touch]').tap()
        }
        if (step === 3) {
          await guide.locator('[data-line=green]').tap()
          await expect(page.locator('#briefing')).toHaveAttribute('data-example', 'green')
          await page.locator('#brief-opt').tap()
        }
        await page.tap('#brief-next')
      }
      await expect(guide).toBeHidden()
      await page.reload()
      await ready(page)
      await expect(guide).toBeHidden()
      await page.setViewportSize({ width: 390, height: 844 })
      await page.tap('#help')
      await page.tap('#review-briefing')
      await expect(guide.locator('#brief-opt')).toBeChecked()
      await guide.locator('#brief-skip').tap()
      await expect(page.locator('dialog[open]')).toHaveAttribute('data-mode', 'help')
    })
  }
})

test('browser history leaves a guide opened from How to play and keeps pages in sync', async ({
  page,
}) => {
  await page.goto('/')
  await page.click('#brief-skip')
  await page.click('#track-next')
  await page.click('#help')
  await page.click('#review-briefing')
  await expect(briefing(page)).toBeVisible()
  await page.goBack()
  await ready(page)
  await expect(page.locator('#dialog')).toBeHidden()
  await expect(page.locator('#track-next')).toBeFocused()
  await page.goForward()
  await expect(page.locator('#car-start')).toBeFocused()
  await expect(page.locator('#dialog')).toBeHidden()
})
