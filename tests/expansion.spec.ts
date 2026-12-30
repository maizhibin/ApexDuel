import { devices, expect, type Page, test } from '@playwright/test'
import { circuits } from '../src/game/circuit.ts'
import { openGrid, openTracks } from './navigation.ts'

async function grid(page: Page) {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.goto('/')
  await openGrid(page)
}

const choose = (page: Page, name: string, value: string | number) =>
  page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()

async function checkFilm(page: Page, format: 'landscape' | 'portrait') {
  const cinema = page.locator('#cinema')
  await expect(cinema).toHaveAttribute('data-format', format)
  const film = page.locator('video')
  await expect(film).toHaveAttribute('src', `./trailer/${format}.mp4?v=nordschleife`)
  await expect(film).toHaveAttribute('poster', `./trailer/${format}.jpg?v=nordschleife`)
  await expect
    .poll(
      () =>
        film.evaluate((el: HTMLVideoElement) =>
          el.readyState >= 2 && !el.paused && !el.seeking ? el.currentTime : 0,
        ),
      { timeout: 10000 },
    )
    .toBeGreaterThan(0.1)
  const info = await film.evaluate((v: HTMLVideoElement) => [
    v.videoWidth,
    v.videoHeight,
    Math.round(v.duration),
    v.playsInline,
  ])
  expect(info).toEqual(format === 'landscape' ? [1280, 720, 60, true] : [720, 1280, 60, true])
  await expect(page.locator('#film-buffer')).toBeHidden()
}

test('the trailer loads only after a click, can change aspect, and closes without starting a race', async ({
  page,
}) => {
  const requested = new Set<string>()
  page.on('request', (r) => {
    if (r.url().includes('/trailer/')) requested.add(new URL(r.url()).pathname)
  })
  await grid(page)
  expect(requested.size).toBe(0)
  await page.click('#sound')
  await page.click('#trailer')
  await checkFilm(page, 'landscape')
  await expect(page.locator('#film-drive')).toBeHidden()
  await expect(page.locator('#modal-title')).toContainText('决战纽北')
  expect([...requested].every((s) => s.includes('landscape'))).toBe(true)
  const film = page.locator('video')
  await film.evaluate((v: HTMLVideoElement) => {
    v.currentTime = 8
  })
  await page.click('#film-format')
  await checkFilm(page, 'portrait')
  expect(await film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(7.9)
  await expect(film).toHaveJSProperty('muted', true)
  const ref = await film.elementHandle()
  await page.keyboard.press('Escape')
  await expect(film).toHaveCount(0)
  expect(await ref?.evaluate((v: HTMLVideoElement) => v.paused && !v.hasAttribute('src'))).toBe(true)
  await expect(page.locator('#trailer')).toBeFocused()
  await openGrid(page)
  await page.click('#start')
  await expect(page.locator('#trailer')).toBeHidden()
})

test('the trailer end card previews the dusk race without changing the saved grid', async ({ page }) => {
  await grid(page)
  const settings = () => page.evaluate(() => localStorage.getItem('apex.garage.v1'))
  const before = await settings()
  await page.click('#trailer')
  await checkFilm(page, 'landscape')
  const jump = (time: number) =>
    page.locator('video').evaluate((film: HTMLVideoElement, t) => {
      film.currentTime = t
    }, time)
  const drive = page.getByRole('button', { name: '挑战纽北' })
  await jump(55)
  await expect(drive).toBeVisible()
  await jump(12)
  await expect(drive).toBeHidden()
  await jump(55)
  await expect(drive).toBeVisible()
  await page.click('#film-format')
  await checkFilm(page, 'portrait')
  await drive.click()
  await expect(page.locator('video')).toHaveCount(0)
  const info = page.locator('#shared-info')
  for (const text of ['纽博格林北环', '正向', '1 圈', '单人赛', 'AI × 3 · 自适应', '晴天', '黄昏'])
    await expect(info).toContainText(text)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toBeHidden()
  expect(await settings()).toBe(before)
})

test('the English player keeps subtitles available across edits and offers the race after playback', async ({
  page,
}) => {
  await page.goto('/?lang=en')
  await openTracks(page)
  await page.click('#trailer')
  const film = page.locator('video')
  for (const format of ['landscape', 'portrait'] as const) {
    if (format === 'portrait') await page.click('#film-format')
    await checkFilm(page, format)
    await expect
      .poll(() =>
        film.evaluate((v: HTMLVideoElement) => {
          const track = v.textTracks[0]
          return [track?.language, track?.mode, (track?.cues?.length ?? 0) > 0]
        }),
      )
      .toEqual(['en', 'showing', true])
  }
  await film.evaluate((v: HTMLVideoElement) => {
    v.textTracks[0].mode = 'disabled'
  })
  await page.click('#film-format')
  await checkFilm(page, 'landscape')
  expect(await film.evaluate((v: HTMLVideoElement) => v.textTracks[0].mode)).toBe('disabled')
  await film.evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 0.5
  })
  await expect(film).toHaveJSProperty('ended', true)
  await page.getByRole('button', { name: 'Race the Ring' }).click()
  await expect(page.locator('#shared-info')).toContainText('Nordschleife')
  await page.click('#apply-race')
  await expect(page.locator('#setup')).toContainText('Nordschleife')
  await expect(page.locator('#solo')).toHaveAttribute('aria-pressed', 'true')
})

test('the trailer can change quality and format without losing progress, captions or mute', async ({
  page,
}) => {
  await page.goto('/?lang=en')
  await openTracks(page)
  const film = page.locator('#film')
  const quality = page.getByRole('combobox', { name: 'Video quality' })
  await page.click('#trailer')
  await checkFilm(page, 'landscape')
  await film.evaluate((v: HTMLVideoElement) => {
    v.muted = true
    v.textTracks[0].mode = 'disabled'
    v.currentTime = 17
  })
  await quality.selectOption('lite')
  for (const width of [960, 540]) {
    if (width === 540) await page.click('#film-format')
    await expect(film).toHaveJSProperty('videoWidth', width)
    await expect(page.locator('#film-buffer')).toBeHidden()
    await expect(film).toHaveJSProperty('muted', true)
    const state = await film.evaluate((v: HTMLVideoElement) => [
      v.currentTime >= 17,
      v.textTracks[0].mode,
    ])
    expect(state).toEqual([true, 'disabled'])
  }
  await quality.selectOption('hd')
  await checkFilm(page, 'portrait')
  expect(await film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThanOrEqual(17)
})

test('a stalled trailer switches to the SD stream and can still launch the challenge', async ({
  page,
}) => {
  await grid(page)
  await page.route('**/trailer/landscape.mp4*', () => {})
  await page.click('#trailer')
  const film = page.locator('#film')
  await expect(page.locator('#film-buffer')).toBeVisible()
  await expect(page.locator('#film-quality')).toHaveValue('lite', { timeout: 12000 })
  await expect(film).toHaveJSProperty('videoWidth', 960)
  await expect(film).toHaveJSProperty('duration', 60)
  await expect(page.locator('#film-buffer')).toBeHidden()
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0)
  await expect(film).toHaveAttribute('src', './trailer/landscape-lite.mp4?v=stream')
  await film.evaluate((v: HTMLVideoElement) => {
    v.currentTime = 56
  })
  await page.click('#film-drive')
  await expect(page.locator('#shared-info')).toContainText('纽博格林北环')
})

test('the trailer can still play when the server rejects media range requests', async ({ page }) => {
  await grid(page)
  const lite = '**/trailer/landscape-lite.mp4*'
  await page.route(lite, (route) =>
    route.request().resourceType() === 'xhr' ? route.continue() : route.fulfill({ status: 416 }),
  )
  await page.click('#trailer')
  await checkFilm(page, 'landscape')
  await page.selectOption('#film-quality', 'lite')
  const film = page.locator('#film')
  await expect(film).toHaveAttribute('src', /^blob:/)
  await expect(film).toHaveJSProperty('videoWidth', 960)
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0)
  await expect(page.locator('#film-error')).toBeHidden()
})

test('the trailer offers a retry when neither quality loads', async ({ page }) => {
  await grid(page)
  await page.route('**/trailer/landscape.mp4*', (route) => route.fulfill({ status: 503 }))
  const lite = '**/trailer/landscape-lite.mp4*'
  await page.route(lite, (route) => route.fulfill({ status: 503 }))
  await page.click('#trailer')
  await expect(page.locator('#film-error')).toBeVisible()
  await expect(page.locator('#film-buffer')).toBeHidden()
  await page.unroute(lite)
  await page.click('#film-retry')
  await expect(page.locator('#film')).toHaveJSProperty('videoWidth', 960)
  await expect(page.locator('#film-error')).toBeHidden()
})

test('closing the trailer cancels a pending SD download', async ({ page }) => {
  await grid(page)
  await page.click('#trailer')
  await checkFilm(page, 'landscape')
  await page.route('**/trailer/landscape-lite.mp4*', (route) => {
    if (route.request().resourceType() !== 'xhr') return route.fulfill({ status: 416 })
  })
  const pending = page.waitForRequest((r) => r.resourceType() === 'xhr' && r.url().includes('-lite.mp4'))
  await page.selectOption('#film-quality', 'lite')
  const request = await pending
  const cancelled = page.waitForEvent('requestfailed', (r) => r === request)
  await page.keyboard.press('Escape')
  await cancelled
  await expect(page.locator('video')).toHaveCount(0)
  await page.click('#trailer')
  await checkFilm(page, 'landscape')
})

for (const device of ['iPhone 13', 'iPad (gen 7)']) {
  test.describe(device, () => {
    test.use({ hasTouch: true, userAgent: devices[device].userAgent })
    test('opens the appropriate edit in both device orientations', async ({ page }) => {
      const phone = device.startsWith('iPhone')
      const [short, long] = phone ? [390, 844] : [768, 1024]
      await page.setViewportSize({ width: short, height: long })
      await grid(page)
      await page.tap('#trailer')
      await checkFilm(page, 'portrait')
      await page.tap('dialog .close')
      await page.setViewportSize({ width: long, height: short })
      await page.tap('#trailer')
      await checkFilm(page, phone ? 'portrait' : 'landscape')
      await page.tap('dialog .close')
      await expect(page.locator('video')).toHaveCount(0)
    })
  })
}

test('garage previews both finish layers, respects cancel and keeps independent driver choices', async ({
  page,
}) => {
  test.setTimeout(60000)
  await grid(page)
  await page.click('#garage-0')
  await choose(page, 'vehicle', 'f296')
  await page.click('#paint')
  await expect(page.locator('input[name="paint"]')).toHaveCount(12)
  await expect(page.locator('input[name="pattern"]')).toHaveCount(6)
  const photo = () => page.locator('#studio canvas').screenshot()
  const before = await photo()
  await choose(page, 'paint', 8)
  const teal = await photo()
  expect(before.equals(teal)).toBe(false)
  await choose(page, 'pattern', 3)
  expect(teal.equals(await photo())).toBe(false)
  await page.click('#tune')
  await page.click('[data-cmd=reset]')
  await page.click('#garage-options .action')
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Ferrari 296 GT3.*孔雀青.*方格旗/)
  await page.click('#garage-1')
  await choose(page, 'vehicle', 'rcf')
  await page.click('#paint')
  await choose(page, 'paint', 10)
  await choose(page, 'pattern', 4)
  await page.click('#garage-options .action')
  await page.click('#garage-0')
  await page.click('#paint')
  await choose(page, 'paint', 6)
  await choose(page, 'pattern', 5)
  await page.keyboard.press('Escape')
  await page.click('#solo')
  await page.click('#duel')
  await page.reload()
  await openGrid(page)
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Ferrari 296 GT3.*孔雀青.*方格旗/)
  await expect(page.locator('#garage-1')).toHaveAccessibleName(/Lexus RC F GT3.*英伦绿.*闪电/)
  await page.click('#garage-1')
  await expect(page.locator('#models label:has(:checked)')).toBeInViewport()
  await page.click('#paint')
  await expect(page.locator('#paint-name')).toHaveText('英伦绿')
  await expect(page.locator('input[name="pattern"]:checked')).toHaveValue('4')
  await choose(page, 'paint', 8)
  await page.click('#garage-options .action')
  await expect(page.locator('#garage-1')).toHaveAccessibleName(/孔雀青.*闪电/)
  const dots = await page
    .locator('#map circle')
    .evaluateAll((nodes) => nodes.map((dot) => getComputedStyle(dot).fill))
  expect(new Set(dots).size).toBe(2)
})

test('each category remembers its own track when switching between all three', async ({ page }) => {
  await grid(page)
  await page.click('#setup')
  const choices = [
    ['original', 2],
    ['f1', 5],
    ['ring', 7],
  ] as const
  for (const [series, index] of choices) {
    await page.click(`[data-cmd="${series}"]`)
    await choose(page, 'layout', index)
  }
  const profile = page.locator('.layout .profile')
  await expect(profile).toBeVisible()
  await expect(page.locator('.layout .relief')).toHaveText('高差 293 m')
  await expect(page.locator('.ring-source a')).toHaveCount(3)
  await expect(page.locator('.ring-source a').last()).toHaveAttribute('href', /docs\/NORDSCHLEIFE\.md$/)
  await expect(profile).toHaveCSS('transform', 'none')
  await choose(page, 'direction', 'reverse')
  await expect(profile).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)')
  for (const [series, index] of choices) {
    await page.click(`[data-cmd="${series}"]`)
    await expect(page.locator('input[name=layout]:checked')).toHaveValue(String(index))
    await expect(page.locator('input[name=direction]:checked')).toHaveValue('reverse')
    if (series === 'original') {
      await expect(page.locator('.layout .relief')).toHaveText(
        [30, 14, 40, 18, 58, 64, 78].map((metres) => `高差 ${metres} m`),
      )
    }
    if (series === 'f1') {
      await expect(page.locator('.layout .relief')).toHaveText([
        '高差 12.6 m',
        '高差 11.3 m',
        '高差 7.4 m',
        '高差 63.3 m',
      ])
      await expect(profile).toHaveCount(4)
      const lines = await profile
        .locator('polyline')
        .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('points')))
      expect(new Set(lines).size).toBe(4)
      for (const graph of await profile.all()) {
        await expect(graph).toBeVisible()
        await expect(graph).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)')
      }
      await expect(page.locator('.gp-source a').first()).toHaveAttribute(
        'href',
        /openstreetmap.org\/copyright$/,
      )
      await expect(page.locator('.gp-source a').last()).toHaveAttribute('href', /docs\/GRAND-PRIX\.md$/)
    }
  }
})

test('all layouts can be driven in both directions and reopening setup retains the choice', async ({
  page,
}) => {
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await grid(page)
  expect(circuits.length).toBe(13)
  const setup = page.locator('#setup')
  for (const c of circuits) {
    let outline: string | null = null
    for (const dir of ['reverse', 'forward']) {
      await setup.click()
      await page.click(`[data-cmd="${c.series}"]`)
      await choose(page, 'layout', c.index)
      await choose(page, 'direction', dir)
      await page.click('#options .action')
      await expect(setup).toHaveAttribute('data-direction', dir)
      await expect(setup).toContainText(c.name)
      // The lake stays north-up. Its start arrow rotates while the shoreline
      // stays fixed, unlike the racing circuits' directional path geometry.
      const path =
        c.series === 'city'
          ? await setup.locator('.lake-map path[transform]').getAttribute('transform')
          : await setup.locator('path').first().getAttribute('d')
      expect(path).not.toEqual(outline)
      outline = path
      await setup.click()
      await expect(page.locator('[name=layout]:checked')).toHaveValue(String(c.index))
      await expect(page.locator('[name=direction]:checked')).toHaveValue(dir)
      await page.keyboard.press('Escape')
    }
  }
  await setup.click()
  await page.click('[data-cmd="ring"]')
  await choose(page, 'direction', 'reverse')
  await choose(page, 'laps', 1)
  await page.click('#options .action')
  await page.click('#start')
  await page.keyboard.down('w')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 10000 })
  await expect.poll(() => page.locator('.p1 .speed').innerText().then(Number)).toBeGreaterThan(5)
  await page.keyboard.press('Escape')
  await page.click('[data-cmd=grid]')
  await expect(setup).toHaveAttribute('data-direction', 'reverse')
  await expect(setup).toContainText('纽博格林北环')
  expect(errors).toEqual([])
})

// Count actual GPU work, not wall-clock time, which varies with the GPU.
// Disable idle callbacks to exercise the countdown fallback used by Safari.
for (const rivals of [0, 4])
  test(`a cold chase start primes cabin buffers and programs before lights-out with ${rivals} AI`, async ({
    page,
  }) => {
    await page.addInitScript((count) => {
      if (count)
        localStorage.setItem(
          'apex.garage.v1',
          JSON.stringify({ mode: 'duel', duelOpponents: count, weather: 'rain' }),
        )
      localStorage.setItem('apex.view.0', 'chase')
      localStorage.setItem('apex.view.1', 'chase')
      Object.defineProperty(window, 'requestIdleCallback', { value: undefined })
      const proto = WebGL2RenderingContext.prototype
      const nativeBuffer = proto.createBuffer
      const link = proto.linkProgram
      const stats = { buffers: 0, programs: 0 }
      Object.assign(window, { cameraActivity: stats })
      proto.createBuffer = function () {
        if ((this.canvas as HTMLCanvasElement).id === 'track') stats.buffers++
        return nativeBuffer.call(this)
      }
      proto.linkProgram = function (p) {
        if ((this.canvas as HTMLCanvasElement).id === 'track') stats.programs++
        return link.call(this, p)
      }
    }, rivals)
    if (rivals) await page.setViewportSize({ width: 1280, height: 720 })
    const activity = () =>
      page.evaluate(
        () =>
          (window as typeof window & { cameraActivity: { buffers: number; programs: number } })
            .cameraActivity,
      )
    await page.clock.install({ time: new Date(2026, 0, 1) })
    await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
    await grid(page)
    const cold = await activity()
    await page.click('#start')
    for (let i = 0; i < 13; i++) await page.clock.fastForward(250)
    await expect(page.locator('body')).toHaveAttribute('data-status', 'racing')
    const prepared = await activity()
    expect(prepared.buffers - cold.buffers).toBeGreaterThan(100)
    for (const key of ['c', 'm']) {
      await page.keyboard.press(key)
      await page.clock.fastForward(48)
    }
    await expect(page.locator('.player[data-view="cockpit"]')).toHaveCount(2)
    const driving = await activity()
    expect(driving.buffers - prepared.buffers).toBeLessThan(10)
    expect(driving.programs - prepared.programs).toBeLessThanOrEqual(1)
  })

test.describe('touch garage and race directions', () => {
  test.use({ hasTouch: true })
  test('new choices fit small screens without scrolling the dialog', async ({ page }) => {
    test.setTimeout(60000)
    await grid(page)
    const sizes = [
      [320, 480],
      [320, 568],
      [350, 690],
      [375, 667],
      [390, 844],
      [480, 320],
      [568, 320],
      [667, 375],
      [844, 390],
      [874, 292],
      [932, 430],
      [768, 1024],
      [1280, 720],
    ]
    const fits = async (selector: string) => {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height })
        const outside = await page.locator('dialog').evaluate((dialog, s) => {
          const box = dialog.getBoundingClientRect()
          return [...dialog.querySelectorAll(`${s},.action,.close`)]
            .filter((n) => {
              const r = n.getBoundingClientRect()
              return (
                !r.width ||
                r.left < box.left ||
                r.top < box.top ||
                r.right > box.right + 1 ||
                r.bottom > box.bottom + 1
              )
            })
            .map((n) => n.id || n.textContent)
        }, selector)
        expect(outside, `${selector} at ${width}×${height}`).toEqual([])
      }
    }
    await page.tap('#garage-0')
    await page.tap('#paint')
    await fits('.garage-tabs button,#appearance label')
    await page.tap('dialog .close')
    await page.tap('#setup')
    for (const group of ['original', 'f1', 'ring']) {
      await page.tap(`[data-cmd="${group}"]`)
      await fits('.direction label,#circuits button,.layout,.ring-source a')
    }
  })
})
