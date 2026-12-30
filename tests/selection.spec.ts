import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, type Route, test } from '@playwright/test'
import { circuits } from '../src/game/circuit.ts'
import { garage } from '../src/game/vehicles.ts'
import { openTracks } from './navigation.ts'

const screen = (page: Page, name: 'tracks' | 'cars' | 'grid') =>
  expect(page.locator('body')).toHaveAttribute('data-screen', name, { timeout: 20000 })
const selected = (page: Page, attr: string) =>
  expect(page.locator(`#selection [${attr}]`)).toHaveAttribute('aria-pressed', 'true')
const setup = (page: Page) => page.evaluate(() => JSON.parse(localStorage['apex.garage.v1']))
const pick = (page: Page, name: string, value: string) =>
  page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

test('Skywing separates bank angle from elevation in both directions', async ({ page }) => {
  for (const [lang, angle] of [
    ['zh-CN', '最大倾角 18°'],
    ['en', 'Max banking 18°'],
  ]) {
    await page.goto(`/?lang=${lang}`)
    await openTracks(page)
    await page.click('[data-track="1"]')
    for (const reverse of [false, true]) {
      await page.click(`[data-reverse=${reverse}]`)
      await expect(page.locator('.track-info .intro-line')).toContainText(angle)
      await expect(page.locator('.track-facts b')).toHaveText(['1.391', '14'])
    }
    await page.click('[data-track="0"]')
    await expect(page.locator('.track-info .intro-line')).not.toContainText(angle)
  }
})

test('slow scenery does not block track selection, the garage or a race start', async ({ page }) => {
  test.slow()
  await page.setViewportSize({ width: 844, height: 390 })
  const held: Route[] = []
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (/WebGL.*(?:INVALID_|OUT_OF_MEMORY)/i.test(message.text())) errors.push(message.text())
  })
  await page.route(/barlow-latin-900-italic-.*\.woff2?$/, (route) => route.abort())
  await page.route(/\/art\/(trees|summits)\.webp$/, (route) => {
    held.push(route)
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect.poll(() => held.length).toBe(2)
  await openTracks(page)
  // WebKit also holds document.fonts.ready while the main page is loading.
  // The picker should finish loading even with both scenery requests stalled.
  await page.waitForLoadState('load', { timeout: 8000 })
  await page.click('[data-reverse=true]')
  await page.click('#track-next')
  await screen(page, 'cars')
  await expect(page.locator('#turntable canvas')).toBeVisible()
  await expect(page.locator('#chosen-course')).toContainText('反向')
  await page.click('#car-start')
  await screen(page, 'grid')
  await expect(page.locator('body')).toHaveAttribute('data-status', /^(countdown|racing)$/)
  // One request completes after the first frame. The other never succeeds.
  const [sky] = await Promise.all([
    page.waitForResponse(/\/art\/summits\.webp$/),
    ...held.map((route) =>
      route.request().url().endsWith('trees.webp') ? route.abort() : route.continue(),
    ),
  ])
  expect(sky.ok()).toBe(true)
  expect(await sky.finished()).toBeNull()
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 60000 })
  await expect(page.locator('#loading')).toBeHidden()
  expect(errors).toEqual([])
})

test('the guide leads to two full selection pages, then starts the chosen split-screen race directly', async ({
  page,
}) => {
  await page.goto('/')
  await openTracks(page)
  await expect(page.locator('#selection')).toBeVisible()
  await expect(page.locator('main')).toBeHidden()
  await expect(page.locator('dialog, #start, #track, #setup').filter({ visible: true })).toHaveCount(0)
  await expect(page.locator('#selection [data-track]')).toHaveCount(circuits.length)
  await page.click('[data-filter=f1]')
  await expect(page.locator('[data-track]:visible')).toHaveCount(
    circuits.filter((c) => c.series === 'f1').length,
  )
  await page.click('[data-track="5"]')
  await page.click('[data-reverse=true]')
  await expect(page.locator('.track-info h2')).toHaveText('上海国际赛车场')
  await expect(page.locator('.course-drawing svg')).toBeVisible()
  await page.click('#track-next')
  await screen(page, 'cars')
  await expect(page.locator('dialog')).toBeHidden()
  await expect(page.locator('#chosen-course')).toContainText('上海国际赛车场 · 反向')
  await expect(page.locator('#selection [data-car]')).toHaveCount(garage.length)
  await expect(page.locator('#turntable canvas')).toBeVisible()
  await page.click('[data-car=amg]')
  await page.click('#driver-choice [data-driver="1"]')
  await page.click('[data-filter=prototype]')
  await page.click('[data-car=nova]')
  await expect(page.locator('#turntable canvas')).toHaveAccessibleName(/Nova P1/)
  await page.click('#driver-choice [data-driver="0"]')
  await selected(page, 'data-car=amg')
  await expect(page.locator('#turntable canvas')).toHaveAccessibleName(/Mercedes-AMG GT3/)
  await expect(page.locator('[data-car=amg] canvas')).toBeVisible()
  await expect(page.locator('#selection [data-car] canvas')).toHaveCount(1)
  await expect(page.locator('#panel-0')).toBeHidden()
  await page.click('#car-start')
  await screen(page, 'grid')
  await expect(page.locator('#selection')).toBeHidden()
  await expect(page.locator('#panel-0')).toHaveAttribute('data-vehicle', 'amg')
  await expect(page.locator('#panel-1')).toHaveAttribute('data-vehicle', 'nova')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'countdown')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 12000 })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '返回选车' }).click()
  await screen(page, 'cars')
  await selected(page, 'data-car=amg')
  await page.click('#car-back')
  await selected(page, 'data-track="5"')
  await selected(page, 'data-reverse=true')
  await page.reload()
  await openTracks(page)
  await selected(page, 'data-track="5"')
  await selected(page, 'data-reverse=true')
  expect((await setup(page)).vehicles).toEqual(['amg', 'nova'])
})

test('setup and livery dialogs are optional and return to the same selection', async ({ page }) => {
  await page.goto('/')
  await openTracks(page)
  await page.click('#solo')
  await page.click('[data-filter=ring]')
  await expect(page.locator('[data-track]:visible')).toHaveCount(1)
  await expect(page.locator('#next-item')).toBeDisabled()
  await page.click('#event-options')
  await expect(page.locator('#circuits')).toBeHidden()
  await expect(page.locator('#active-route')).toHaveText('纽博格林北环')
  await pick(page, 'weather', 'rain')
  await pick(page, 'time', 'night')
  await page.click('#options .action')
  await screen(page, 'tracks')
  await expect(page.locator('#event-options')).toContainText('雨天')
  await expect(page.locator('#event-options')).toContainText('夜晚')
  await page.click('#track-next')
  await expect(page.locator('#driver-choice')).toBeHidden()
  await page.click('[data-car=huracan]')
  await page.click('#car-paint')
  await expect(page.locator('.garage-tabs [data-cmd=models]')).toBeHidden()
  await expect(page.locator('#garage-options')).toHaveClass(/painting/)
  await pick(page, 'pattern', '4')
  await page.keyboard.press('Escape')
  await expect(page.locator('#turntable canvas')).toBeVisible()
  await selected(page, 'data-car=huracan')
  expect((await setup(page)).setup[0].pattern).not.toBe(4)
  await page.click('#car-tune')
  await expect(page.locator('#garage-options')).toHaveClass(/tuning/)
  await pick(page, 'tyre', 'drift')
  await page.click('#garage-options .action')
  await expect(page.locator('#turntable canvas')).toBeVisible()
  expect((await setup(page)).setup[0].tyre).toBe('drift')
  await page.click('#grid-preview')
  await screen(page, 'grid')
  await expect(page.locator('#selection')).toBeHidden()
  await expect(page.locator('#setup')).toHaveAccessibleName(/纽博格林北环.*雨天.*夜晚/)
  await page.click('#selection-home')
  await screen(page, 'tracks')
  await selected(page, 'data-class=ring')
})

test('car performance tracks stay aligned when model names change length', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await openTracks(page)
  await page.click('#solo')
  await page.click('#track-next')
  await page.evaluate(() => document.fonts.ready)

  const measure = async (model: string) => {
    await page.click(`[data-car=${model}]`)
    await selected(page, `data-car=${model}`)
    const widths = await page
      .locator('#car-bars i')
      .evaluateAll((tracks) => tracks.map((track) => track.clientWidth))
    const speedEnd = await page
      .locator('#car-bars b')
      .first()
      .evaluate((fill) => fill.getBoundingClientRect().right)
    return { widths, speedEnd }
  }

  const amg = await measure('amg')
  const huracan = await measure('huracan')
  expect(amg.widths).toHaveLength(4)
  expect(Math.min(...amg.widths)).toBeGreaterThan(0)
  expect(amg.widths).toEqual(huracan.widths)
  expect(amg.speedEnd).toBeGreaterThan(huracan.speedEnd)
})

test('switching GTs reuses showroom shaders and releases the old car buffers', async ({ page }) => {
  await page.goto('/')
  await openTracks(page)
  await page.click('#track-next')
  const audit = await page.locator('#turntable canvas').evaluate(async (canvas) => {
    const gl = (canvas as HTMLCanvasElement).getContext('webgl2')
    if (!gl) throw Error('Missing showroom context')
    const used = new Set<WebGLProgram>()
    const buffers = new Set<WebGLBuffer>()
    const use = gl.useProgram.bind(gl)
    const create = gl.createBuffer.bind(gl)
    const remove = gl.deleteBuffer.bind(gl)
    gl.useProgram = (program) => {
      if (program) used.add(program)
      use(program)
    }
    gl.createBuffer = () => {
      const buffer = create()
      buffers.add(buffer)
      return buffer
    }
    gl.deleteBuffer = (buffer) => {
      if (buffer) buffers.delete(buffer)
      remove(buffer)
    }
    const show = async (model: string) => {
      used.clear()
      document.querySelector<HTMLButtonElement>(`[data-car="${model}"]`)?.click()
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      return new Set(used)
    }
    const first = await show('amg')
    const previous = [...buffers]
    const second = await show('gt3r')
    return {
      first: first.size,
      shared: [...first].filter((program) => second.has(program)).length,
      created: previous.length,
      retained: previous.filter((buffer) => buffers.has(buffer)).length,
    }
  })
  expect(audit.created).toBeGreaterThan(0)
  expect(audit.retained).toBe(0)
  expect(audit.shared).toBeGreaterThan(audit.first / 2)
})

test('a daily pick previews the changed track and saves only on confirmation', async ({ page }) => {
  await page.goto('/?lang=en')
  await openTracks(page)
  await page.click('[data-filter=ring]')
  const name = await page.locator('.track-info h2').innerText()
  await page.click('#event-options')
  await page.click('#daily')
  const track = await page.locator('input[name=layout]:checked').inputValue()
  const dailyName = await page.locator(`[data-track="${track}"] .tile-name`).textContent()
  await expect(page.locator('#active-route')).toHaveText(dailyName ?? '')
  await page.keyboard.press('Escape')
  await expect(page.locator('.track-info h2')).toHaveText(name, { useInnerText: true })
  await page.click('#event-options')
  await page.click('#daily')
  await page.click('#options .action')
  await selected(page, `data-track="${track}"`)
  await expect(page.locator('.track-info h2')).toHaveText(dailyName ?? '')
})

test('keyboard, history and model rotation do not drive or start a race in the background', async ({
  page,
}) => {
  await page.goto('/?lang=en')
  await openTracks(page)
  await page.keyboard.press('ArrowRight')
  await selected(page, 'data-track="1"')
  await page.keyboard.press('Enter')
  await screen(page, 'cars')
  await expect(page.locator('#car-start')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await selected(page, 'data-car=amg')
  const model = page.locator('#turntable canvas')
  await model.focus()
  const before = await model.screenshot()
  await page.keyboard.press('ArrowRight')
  await selected(page, 'data-car=amg')
  expect(await model.screenshot()).not.toEqual(before)
  await page.goBack()
  await screen(page, 'tracks')
  await selected(page, 'data-track="1"')
  await page.goForward()
  await screen(page, 'cars')
  await selected(page, 'data-car=amg')
  await page.keyboard.press('Escape')
  await screen(page, 'tracks')
  await expect(page.locator('#track-next')).toBeFocused()
  await page.keyboard.press('Space')
  await screen(page, 'cars')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid')
  await expect(page.locator('#track')).toBeHidden()
  await page.keyboard.press('Space')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'countdown')
})

test.describe('touch navigation', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('swiping either strip scrolls it without changing the selection', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'CDP touch injection requires Chrome')
    const client = await page.context().newCDPSession(page)
    await page.goto('/')
    await openTracks(page)
    for (const step of ['tracks', 'cars']) {
      if (step === 'cars') await page.tap('#track-next')
      const rail = page.locator('#choice-rail')
      const y = await rail.evaluate((node) => {
        const box = node.getBoundingClientRect()
        return box.top + box.height / 2
      })
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 316, y }] })
      for (let x = 288; x >= 48; x -= 24) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(() => rail.evaluate((node) => node.scrollLeft)).toBeGreaterThan(90)
      await selected(page, step === 'tracks' ? 'data-track="0"' : 'data-car=m4')
    }
  })
  test('portrait to landscape keeps the active car, filter and race actions tappable', async ({
    page,
  }) => {
    await page.goto('/?lang=en')
    await openTracks(page)
    await page.tap('#trial')
    await page.tap('[data-filter=city]')
    await expect(page.locator('.track-info h2')).toContainText('West Lake')
    await page.tap('[data-reverse=true]')
    await page.tap('#track-next')
    await page.tap('[data-filter=formula]')
    await selected(page, 'data-car=formula')
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(page.locator('[data-car]:visible')).toHaveCount(1)
    await expect(page.locator('#car-start')).toBeInViewport({ ratio: 0.99 })
    await page.tap('#car-back')
    await selected(page, 'data-reverse=true')
    await page.tap('#track-next')
    await selected(page, 'data-car=formula')
    await page.tap('#car-start')
    await expect(page.locator('body')).toHaveAttribute('data-status', 'countdown')
    await expect(page.locator('#panel-0')).toHaveAttribute('data-vehicle', 'formula')
  })
})

test('the offline HTML includes the scene art and every car thumbnail', async ({ page }) => {
  const file = pathToFileURL(resolve('dist/APEX-DUEL.html'))
  const requests: string[] = []
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url())
  })
  await page.goto(file.href)
  await openTracks(page)
  await expect(page.locator('#trailer')).toBeHidden()
  await expect(page.locator('#stage-art')).toBeVisible()
  expect(
    await page
      .locator('#stage-art')
      .evaluate((node) =>
        getComputedStyle(node, '::before').backgroundImage.startsWith('url("data:image/webp'),
      ),
  ).toBe(true)
  await page.click('#track-next')
  await expect
    .poll(() =>
      page
        .locator('[data-car] img')
        .evaluateAll(
          (images) => images.filter((image) => (image as HTMLImageElement).naturalWidth > 0).length,
        ),
    )
    .toBe(garage.length)
  expect(requests).toEqual([])
})
