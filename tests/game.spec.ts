import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, type Route, test } from '@playwright/test'
import { garage, vehicles } from '../src/game/vehicles.ts'
import { keyboardLap } from './drive-lap.ts'
import { openGrid, openTracks } from './navigation.ts'

const offline = pathToFileURL(resolve('dist/APEX-DUEL.html')).href
async function status(page: Page, phase: string) {
  if (phase === 'grid') return openGrid(page)
  await expect(page.locator('body')).toHaveAttribute('data-status', phase, { timeout: 10000 })
}
const speed = (page: Page, id: number) => page.locator(`.p${id} .speed`).innerText().then(Number)
async function load(page: Page, url = '/') {
  // A physical gamepad being used in another browser can otherwise start a
  // race in headless Chromium. These cases exercise keys and touch only.
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.goto(url)
  await status(page, 'grid')
  await expect(page.locator('.player')).toHaveCount(2)
  await expect(page.locator('#start')).toBeVisible()
}

test('grid controls, help, lap changes and keyboard focus after closing a dialog', async ({ page }) => {
  await load(page)
  await expect(page.locator('.joystick:visible')).toHaveCount(0)
  await expect(page.locator('.p1 .gas .kbd')).toBeVisible()
  await page.locator('#sound').click()
  await expect(page.locator('#sound')).toHaveAccessibleName('开启声音')
  await page.locator('#sound').click()
  await expect(page.locator('#sound')).toHaveAccessibleName('关闭声音')
  await page.locator('#setup').click()
  await page.locator('label:has(input[name="layout"][value="2"])').click()
  await page.locator('.laps label').last().click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#setup')).toContainText('云峰国际赛道')
  await page.locator('#setup').click()
  await page.locator('label:has(input[name="layout"][value="2"])').click()
  await page.locator('.laps label').last().click()
  await page.getByRole('button', { name: '确认设置' }).click()
  await expect(page.locator('#setup')).toContainText('银杉挑战赛道')
  await expect(page.locator('.total')).toHaveText(['5', '5'])
  await page.locator('#help').click()
  await expect(page.locator('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Space')
  await status(page, 'countdown')
  await page.keyboard.press('Escape')
  await expect(page.locator('#modal-title')).toHaveText('比赛暂停')
  await page.locator('dialog').getByRole('button', { name: '操作说明' }).click()
  await page.getByRole('button', { name: '知道了' }).click()
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  await page.getByRole('button', { name: '返回发车区' }).click()
  await status(page, 'grid')
})

test('independent keyboard inputs, brake, pause, focus loss and rematch', async ({ page }) => {
  await load(page)
  await page.click('#start')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  await expect(page.locator('.gas.down')).toHaveCount(2)
  await expect(page.locator('.speed')).toHaveText(['0', '0'])
  await status(page, 'racing')
  await expect.poll(() => speed(page, 1)).toBeGreaterThan(35)
  await expect.poll(() => speed(page, 2)).toBeGreaterThan(35)
  await page.keyboard.down('d')
  await page.keyboard.down('ArrowLeft')
  await expect(page.locator('#panel-0 .right')).toHaveClass(/down/)
  await expect(page.locator('#panel-1 .left')).toHaveClass(/down/)
  await page.keyboard.up('d')
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.down('ArrowDown')
  await expect(page.locator('#panel-1 .gear')).toHaveText('R')
  expect(await speed(page, 1)).toBeGreaterThan(await speed(page, 2))
  await page.keyboard.up('ArrowDown')
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  await expect(page.locator('dialog')).toBeVisible()
  const stamp = await page.locator('time').first().textContent()
  await page.waitForTimeout(310)
  await expect(page.locator('time').first()).toHaveText(stamp ?? '')
  await page.keyboard.press('Space')
  await expect(page.locator('dialog')).toBeHidden()
  await expect(page.locator('time').first()).not.toHaveText(stamp ?? '')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  await page.getByRole('button', { name: '重新开始' }).click()
  await status(page, 'countdown')
  await expect(page.locator('time')).toHaveText(['00:00.000', '00:00.000'])
  await expect(page.locator('.speed')).toHaveText(['0', '0'])
})

test('each driver can switch a live pane, including when the other driver is steering', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await load(page)
  const screen = (id: number) => page.locator(`#panel-${id}`)
  const camera = (id: number) => page.locator(`#camera-${id}`)
  const view = (id: number, mode: string) => expect(screen(id)).toHaveAttribute('data-view', mode)
  await view(0, 'cockpit')
  await view(1, 'chase')
  await expect(camera(1)).toHaveAccessibleName(/P2.*车内.*M/)
  // Compare the actual 3D view, excluding the buttons, timer and keyboard hints.
  const pixels = (id: number) =>
    page.screenshot({ clip: { x: 133 + 720 * id, y: 413, width: 440, height: 300 } })
  const left = await pixels(0),
    right = await pixels(1)
  await page.keyboard.press('m')
  await view(1, 'cockpit')
  expect((await pixels(1)).equals(right)).toBe(false)
  expect((await pixels(0)).equals(left)).toBe(true)
  await camera(0).click()
  await view(0, 'windshield')
  const bonnet = await pixels(0)
  await camera(0).click()
  await view(0, 'bumper')
  const bumper = await pixels(0)
  expect(await changedFraction(page, bonnet, bumper)).toBeGreaterThan(0.1)
  await camera(0).click()
  await view(0, 'chase')
  expect((await pixels(0)).equals(left)).toBe(false)
  await page.keyboard.press('Space')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  await page.keyboard.press('c')
  await view(0, 'cockpit')
  await status(page, 'racing')
  await expect.poll(() => speed(page, 1)).toBeGreaterThan(30)
  await page.keyboard.down('d')
  await expect(screen(0)).toHaveClass(/cornering/)
  await camera(1).click()
  await view(1, 'windshield')
  await camera(1).click()
  await view(1, 'bumper')
  await camera(1).click()
  await view(1, 'chase')
  await expect.poll(() => speed(page, 2)).toBeGreaterThan(30)
  await expect(page.locator('.gas.down')).toHaveCount(2)
  await page.keyboard.up('d')
  await page.keyboard.up('w')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('Escape')
  await page.keyboard.press('c')
  await view(0, 'cockpit')
  await page.getByRole('button', { name: '返回发车区' }).click()
  await view(0, 'cockpit')
  await view(1, 'chase')
  expect(errors).toEqual([])
})

// Clip to the mirror glass, excluding the frame, HUD and forward view.
async function mirrorGlass(page: Page, id: number) {
  const box = await page.locator(`#mirror-${id}`).boundingBox()
  if (!box) throw new Error('Missing mirror bounds')
  return page.screenshot({
    clip: {
      x: box.x + box.width * 0.2,
      y: box.y + box.height * 0.3,
      width: box.width * 0.6,
      height: box.height * 0.4,
    },
  })
}

// Browser compositing can round a channel up or down by one level even
// for stationary scenery. Measure visible changes in the decoded pixels.
async function changedFraction(page: Page, before: Buffer, after: Buffer) {
  return page.evaluate(
    async (pair) => {
      const [a, b] = await Promise.all(
        pair.map(async (src) => {
          const image = new Image()
          image.src = src
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = image.width
          canvas.height = image.height
          const ctx = canvas.getContext('2d')
          if (!ctx) throw new Error('Cannot read pixels')
          ctx.drawImage(image, 0, 0)
          return ctx.getImageData(0, 0, image.width, image.height).data
        }),
      )
      if (a.length !== b.length) throw new Error('Image changed size')
      let changes = 0
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 2) changes++
      return changes / a.length
    },
    [before, after].map((img) => `data:image/png;base64,${img.toString('base64')}`),
  )
}

test('racing line toggles both views, respects cancellation and survives reload and restart', async ({
  page,
}) => {
  await load(page)
  const toggle = page.getByRole('button', { name: '最佳路线引导线' })
  const option = page.getByRole('switch', { name: '最佳路线引导线' })
  const enabled = (value: boolean) => expect(toggle).toHaveAttribute('aria-pressed', String(value))
  const road = (i: number) => page.screenshot({ clip: { x: i * 720, y: 320, width: 720, height: 210 } })
  const left = await road(0)
  const right = await road(1)
  const mirror = await mirrorGlass(page, 0)
  await enabled(true)
  await page.keyboard.down('l')
  await page.keyboard.down('l')
  await page.keyboard.up('l')
  await enabled(false)
  expect(await changedFraction(page, left, await road(0))).toBeGreaterThan(0.005)
  expect(await changedFraction(page, right, await road(1))).toBeGreaterThan(0.005)
  expect(await changedFraction(page, mirror, await mirrorGlass(page, 0))).toBeLessThan(0.001)
  await page.click('#setup')
  await expect(option).not.toBeChecked()
  await option.click()
  await page.keyboard.press('Escape')
  await enabled(false)
  await page.reload()
  await status(page, 'grid')
  await enabled(false)
  await page.click('#setup')
  await option.click()
  await page.getByRole('button', { name: '确认设置' }).click()
  await enabled(true)
  expect(await changedFraction(page, left, await road(0))).toBeLessThan(0.001)
  await page.click('#solo')
  await page.keyboard.press('Space')
  await page.keyboard.press('Escape')
  await expect(option).toBeChecked()
  await option.click()
  await page.keyboard.press('l')
  await expect(option).not.toBeChecked()
  await page.getByRole('button', { name: '重新开始' }).click()
  await enabled(false)
  await toggle.click()
  await enabled(true)
  await status(page, 'countdown')
})

test('racing line shows yellow then red and clears only for the driver who brakes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.keyboard.press('Space')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  // Sample the near strip of tarmac in each pane, below the horizon and
  // above the bonnet. Exclude the right-hand red and white kerb in the chase
  // view. Read the composited WebGL image as well as the HUD.
  async function roadInk(id: number, channel: 'red' | 'yellow' | 'green') {
    const crop = await page.screenshot({
      clip: { x: id * 640 + 110, y: 347, width: id === 0 ? 391 : 300, height: 53 },
    })
    return page.evaluate(
      async ({ url, channel }) => {
        const image = new Image()
        image.src = url
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Cannot read road markings')
        ctx.drawImage(image, 0, 0)
        const pixels = ctx.getImageData(0, 0, image.width, image.height).data
        let count = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const [r, g, b] = pixels.subarray(i, i + 3)
          if (
            (channel === 'green' && g - r > 65 && g - b > 25) ||
            (channel === 'red' && r - g > 110 && r - b > 90) ||
            (channel === 'yellow' && r > 175 && g > 145 && b < 100)
          )
            count++
        }
        return count
      },
      { url: `data:image/png;base64,${crop.toString('base64')}`, channel },
    )
  }
  for (let i = 0; i < 37; i++) await page.clock.fastForward(250)
  await expect(page.locator('.p1 .turn')).toHaveText('右弯 · 收油')
  expect(await roadInk(0, 'yellow')).toBeGreaterThan(200)
  await page.clock.fastForward(200)
  await page.clock.fastForward(150)
  await expect(page.locator('.turn.brake')).toHaveCount(2)
  expect(await roadInk(0, 'red')).toBeGreaterThan(300)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  for (const ms of [200, 200, 150]) await page.clock.fastForward(ms)
  await expect(page.locator('.p1 .turn')).toHaveText('右弯')
  await expect(page.locator('.p2 .turn')).toHaveText('右弯 · 刹车')
  expect(await roadInk(0, 'green')).toBeGreaterThan(300)
  expect(await roadInk(1, 'red')).toBeGreaterThan(300)
  await page.keyboard.press('l')
  await page.clock.fastForward(50)
  await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.p1 .brake.key.down,.p2 .gas.key.down')).toHaveCount(2)
  expect(await roadInk(0, 'green')).toBeLessThan(100)
  expect(await roadInk(1, 'red')).toBeLessThan(100)
  await status(page, 'racing')
})

test('late scenery refreshes the mirror on a stationary grid without user input', async ({ page }) => {
  test.slow()
  const held: Route[] = []
  await page.setViewportSize({ width: 844, height: 480 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    // An idle camera rehearsal must not supply the frame this test expects.
    Object.defineProperty(window, 'requestIdleCallback', { value: undefined })
    localStorage.setItem('apex.view.0', 'cockpit')
  })
  await page.route(/\/art\/(trees|summits)\.webp$/, (route) => {
    held.push(route)
  })
  await page.goto('/')
  await openGrid(page)
  await expect.poll(() => held.length).toBe(2)
  const before = await mirrorGlass(page, 0)
  await Promise.all(held.map((route) => route.continue()))
  await expect
    .poll(async () => changedFraction(page, before, await mirrorGlass(page, 0)), { timeout: 30000 })
    .toBeGreaterThan(0.01)
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid')
})

test('restoring the graphics context redraws both mirrors and the parked showroom car', async ({
  page,
}) => {
  await load(page)
  await page.keyboard.press('m')
  const restore = async (selector: string) => {
    const supported = await page.locator(selector).evaluate(async (element) => {
      const gl = (element as HTMLCanvasElement).getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_lose_context')
      if (!ext) return false
      await new Promise<void>((resolve) => {
        element.addEventListener('webglcontextlost', () => resolve(), { once: true })
        ext.loseContext()
      })
      // Restore on the next task after the lost event has been handled.
      await new Promise<void>((resolve) => {
        element.addEventListener('webglcontextrestored', () => resolve(), { once: true })
        setTimeout(() => ext.restoreContext(), 100)
      })
      return true
    })
    test.skip(!supported, 'This browser cannot simulate WebGL context loss')
  }
  const left = await mirrorGlass(page, 0)
  const right = await mirrorGlass(page, 1)
  await restore('#track')
  expect(await changedFraction(page, left, await mirrorGlass(page, 0))).toBeLessThan(0.01)
  expect(await changedFraction(page, right, await mirrorGlass(page, 1))).toBeLessThan(0.01)
  await page.click('#garage-0')
  const studio = page.locator('#studio canvas')
  const car = await studio.screenshot()
  await restore('#studio canvas')
  expect(await changedFraction(page, car, await studio.screenshot())).toBeLessThan(0.01)
})

test('only the moving driver sees the rear straight move in the mirror', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.keyboard.press('m')
  await page.keyboard.press('Space')
  await page.keyboard.down('w')
  for (let i = 0; i < 4; i++) await page.clock.fastForward(250)
  await status(page, 'countdown')
  expect(await page.locator('.p1 .revs i.lit').count()).toBeGreaterThan(
    await page.locator('.p2 .revs i.lit').count(),
  )
  await expect(page.locator('.speed')).toHaveText(['0', '0'])
  for (let i = 0; i < 8; i++) await page.clock.fastForward(250)
  await status(page, 'racing')
  const left = await mirrorGlass(page, 0)
  const right = await mirrorGlass(page, 1)
  for (let i = 0; i < 9; i++) await page.clock.fastForward(250)
  expect(await speed(page, 1)).toBeGreaterThan(50)
  expect(await speed(page, 2)).toBe(0)
  expect(await changedFraction(page, left, await mirrorGlass(page, 0))).toBeGreaterThan(0.1)
  expect(await changedFraction(page, right, await mirrorGlass(page, 1))).toBe(0)
})

for (const mode of ['arcade', 'simulation'] as const) {
  test(`releasing steering on the starting straight in ${mode} mode`, async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 0, 1) })
    await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
    await load(page)
    await page.click('#trial')
    await page.click('#inputs')
    await expect(page.locator('#drive-arcade')).toHaveAttribute('aria-pressed', 'true')
    if (mode === 'simulation') await page.click('#drive-simulation')
    await page.click('#inputs-done')
    await page.keyboard.press('Space')
    const advance = async (ticks: number) => {
      for (let i = 0; i < ticks; i++) await page.clock.fastForward(250)
    }
    await advance(12)
    await status(page, 'racing')
    await page.keyboard.down('w')
    await advance(12)
    await page.keyboard.down('d')
    await page.clock.fastForward(150)
    await page.keyboard.up('d')
    // Let the tyres settle. Measure travel in two consecutive windows using
    // only the displayed map, with neither AI cars nor overlapping markers.
    await page.clock.fastForward(100)
    const position = () =>
      page.locator('#map #dot-0').evaluate((dot) => ['cx', 'cy'].map((k) => Number(dot.getAttribute(k))))
    const angle = ([x, y]: number[], [u, v]: number[]) => (Math.atan2(v - y, u - x) * 180) / Math.PI
    await advance(3)
    const a = await position()
    await advance(3)
    const b = await position()
    await advance(3)
    const c = await position()
    await page.keyboard.up('w')
    if (mode === 'simulation') {
      expect(angle(a, b)).toBeGreaterThan(3)
      expect(angle(b, c)).toBeCloseTo(angle(a, b), 1)
    } else {
      expect(Math.abs(angle(a, b))).toBeLessThan(1.5)
      expect(Math.abs(angle(b, c))).toBeLessThan(0.4)
    }
  })
}

test('all interiors, camera preferences and single-player input stay independent', async ({ page }) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await load(page)
  await page.click('#solo')
  await page.keyboard.press('m')
  await expect(page.locator('#panel-1')).toHaveAttribute('data-view', 'chase')
  const cluster = () => page.screenshot({ clip: { x: 506, y: 513, width: 432, height: 237 } })
  // The old shared dashboard also changed pixels on every swap (badge and
  // RPM colour). Sample the physical console, clear of the LCD and bonnet.
  const consoleView = () => page.screenshot({ clip: { x: 1000, y: 595, width: 248, height: 127 } })
  const panels = new Map([[garage[0], await consoleView()]])
  let last = await cluster()
  for (const model of [...garage.slice(1), garage[0]]) {
    await page.click('#garage-0')
    await page.locator(`.models input[value="${model}"] + *`).first().click()
    await page.click('#garage-options .action')
    const panel = page.locator('#panel-0')
    await expect(panel).toHaveAttribute('data-vehicle', model)
    await expect(panel).toHaveAttribute('data-view', 'cockpit')
    const next = await cluster()
    expect(next.equals(last)).toBe(false)
    if (model !== garage[0]) {
      const current = await consoleView()
      for (const [other, image] of panels)
        expect(await changedFraction(page, image, current), `${other} / ${model}`).toBeGreaterThan(0.1)
      panels.set(model, current)
    }
    last = next
  }
  await page.click('#duel')
  await page.keyboard.press('Shift+c')
  await page.keyboard.press('m')
  await page.reload()
  await status(page, 'grid')
  await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'chase')
  await expect(page.locator('#panel-1')).toHaveAttribute('data-view', 'cockpit')
  expect(errors).toEqual([])
})

test('standalone file loads without a network or sibling resources', async ({
  page,
  context,
  browserName,
}) => {
  const externalRequests: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith('data:') && r.url() !== offline) externalRequests.push(r.url())
  })
  if (browserName === 'webkit') {
    // WebKit's offline emulation rejects even file:// navigation.
    await context.route(/^https?:/, (route) => route.abort())
  } else await context.setOffline(true)
  await load(page, offline)
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0)
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /^data:image\/png/)
  await page.keyboard.press('l')
  await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'false')
  await page.locator('#guide').click()
  await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#solo').click()
  await page.locator('#garage-0').click()
  await page.locator('.models label').nth(1).click()
  await page.getByRole('button', { name: '确认选车' }).click()
  await expect(page.locator('#garage-0')).toContainText('Mercedes-AMG GT3')
  await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'cockpit')
  await page.keyboard.press('Space')
  await status(page, 'racing')
  await expect(page.locator('#order > div')).toHaveCount(4)
  expect(externalRequests).toEqual([])
})

test('the 3D garage rotates and both selections survive cancellation and mode changes', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await load(page)
  const red = page.locator('#garage-0')
  const blue = page.locator('#garage-1')
  await red.click()
  const choices = page.locator('.models label')
  await expect(choices).toHaveCount(garage.length)
  for (const [i, model] of garage.entries()) {
    const { name } = vehicles[model]
    await choices.nth(i).click()
    await expect(page.locator('#vehicle-info h3')).toHaveText(name)
    await expect(page.locator('#studio canvas')).toHaveAccessibleName(new RegExp(name))
  }
  await page.keyboard.press('Escape')
  await expect(red).toContainText('BMW M4')
  await red.click()
  await choices.nth(1).click()
  const canvas = page.locator('#studio canvas')
  const before = await canvas.screenshot()
  const box = await canvas.boundingBox()
  if (!box) throw new Error('Garage canvas missing')
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.27, box.y + box.height * 0.6, { steps: 4 })
  await page.mouse.up()
  expect((await canvas.screenshot()).equals(before)).toBeFalsy()
  await page.getByRole('button', { name: '确认选车' }).click()
  await blue.click()
  await choices.nth(3).click()
  await page.getByRole('button', { name: '确认选车' }).click()
  await page.locator('#solo').click()
  await expect(page.locator('#panel-1')).toBeHidden()
  await expect(red).toContainText('Mercedes-AMG GT3')
  await page.locator('#ai-settings').click()
  await page.locator('.difficulty label').last().click()
  await page.locator('.opponents label').first().click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#ai-settings')).toContainText('AI × 3 · 自适应')
  await page.locator('#duel').click()
  await expect(page.locator('#panel-1')).toBeVisible()
  await expect(red).toContainText('Mercedes-AMG GT3')
  await expect(blue).toContainText('Porsche 911 GT3 R')
  await expect(page.locator('#map circle')).toHaveCount(2)
  expect(errors).toEqual([])
})

test('solo races support both key sets, five independent rivals, a scored finish and rematch', async ({
  page,
}) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 960, height: 600 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.locator('#sound').click()
  await page.locator('#solo').click()
  await page.locator('#ai-settings').click()
  await page.locator('.layouts label').nth(1).click()
  await page.locator('.laps label').first().click()
  await page.locator('.opponents label').last().click()
  await page.locator('.difficulty label').last().click()
  await page.getByRole('button', { name: '确认设置' }).click()
  await expect(page.locator('#ai-settings')).toContainText('AI × 5 · 专业')
  await expect(page.locator('#panel-1')).toBeHidden()
  await page.keyboard.press('Space')
  const lap = keyboardLap(page, 'solo', 5)
  await lap.driveUntil(() => lap.race.elapsed >= 1.5, true)
  await status(page, 'racing')
  await expect(page.locator('#order > div')).toHaveCount(6)
  await expect(page.locator('#map circle')).toHaveCount(6)
  await expect(page.locator('#order')).toContainText('AI 5')
  expect(await speed(page, 1)).toBeGreaterThan(30)
  await lap.driveUntil(() => lap.race.elapsed >= 1.75)
  await expect(page.locator('#panel-0 .gas')).toHaveClass(/down/)
  await lap.driveUntil(() => lap.race.phase === 'finished')
  await lap.release()
  await status(page, 'finished')
  const result = page.locator('dialog[data-mode=result]')
  await expect(result.locator('.summary')).toHaveText('飞翼高速环道 · 1 圈 · 专业 AI')
  await expect(result.locator('tbody tr')).toHaveCount(6)
  const drivers = await result.locator('tbody strong').allTextContents()
  expect([...drivers].sort()).toEqual(['AI 1', 'AI 2', 'AI 3', 'AI 4', 'AI 5', 'P1'])
  const place = drivers.indexOf('P1') + 1
  expect(place).toBeGreaterThan(1)
  await expect(result.locator('h2')).toHaveText(`你获得第 ${place} 名`)
  const times = await result.locator('tbody td:first-of-type').allTextContents()
  expect(times.slice(0, place)).toEqual([...times.slice(0, place)].sort())
  expect(times[place - 1]).toMatch(/^\d{2}:\d{2}\.\d{3}$/)
  await result.getByRole('button', { name: '再来一局' }).click()
  await status(page, 'countdown')
  await expect(page.locator('#panel-0 time')).toHaveText('00:00.000')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '返回发车区' }).click()
  await expect(page.locator('#ai-settings')).toContainText('AI × 5 · 专业')
  expect(errors).toEqual([])
})

test('one full lap, two scored finishes and a fresh race on the same circuit', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 960, height: 600 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.locator('#sound').click()
  await page.locator('#setup').click()
  await page.getByText('飞翼高速环道', { exact: true }).click()
  await page.locator('.laps label').first().click()
  await page.getByRole('button', { name: '确认设置' }).click()
  await page.keyboard.press('Space')
  const lap = keyboardLap(page, 'duel')
  await lap.driveUntil(() => lap.race.phase === 'finished')
  await lap.release()
  await status(page, 'finished')
  const result = page.locator('dialog[data-mode=result]')
  await expect(result.locator('.summary')).toHaveText('飞翼高速环道 · 1 圈')
  const drivers = await result.locator('tbody th').allTextContents()
  expect([...drivers].sort()).toEqual(['P1', 'P2'])
  const times = await result.locator('tbody td:not(.result-gap)').allTextContents()
  await expect(result.locator('.result-gap')).toHaveText(['—', /^(?:—|\+\d+\.\d{3})$/])
  expect(times).toHaveLength(4)
  for (const t of times) expect(t).toMatch(/^\d{2}:\d{2}\.\d{3}$/)
  expect(times[0]).toBe(times[1])
  expect(times[2]).toBe(times[3])
  expect(times[0] <= times[2]).toBeTruthy()
  await expect(result.locator('h2')).toHaveText(
    times[0] === times[2] ? '双方平局' : `${drivers[0]} 获胜`,
  )
  await result.getByRole('button', { name: '再来一局' }).click()
  await status(page, 'countdown')
  await expect(page.locator('#setup')).toContainText('飞翼高速环道')
  await expect(page.locator('.total')).toHaveText(['1', '1'])
  await expect(page.locator('time')).toHaveText(['00:00.000', '00:00.000'])
  await expect(page.locator('.speed')).toHaveText(['0', '0'])
})

test('split-screen can add four AI without losing either control set or mixing solo preferences', async ({
  page,
}) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 960, height: 600 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.locator('#setup').click()
  await expect(page.locator('#difficulty-field input:checked')).toBeDisabled()
  await page.locator('.opponents label').last().click()
  await expect(page.locator('#difficulty-field input:checked')).toBeEnabled()
  await page.locator('.difficulty label').last().click()
  await page.locator('.layouts label').nth(1).click()
  await page.locator('.laps label').first().click()
  await page.getByRole('button', { name: '确认设置' }).click()
  await expect(page.locator('#map circle')).toHaveCount(6)
  await page.locator('#solo').click()
  await expect(page.locator('#map circle')).toHaveCount(4)
  await page.locator('#duel').click()
  await page.keyboard.press('Space')
  const lap = keyboardLap(page, 'duel', 4)
  await lap.driveUntil(() => lap.race.elapsed >= 2.5)
  await status(page, 'racing')
  await expect(page.locator('.position')).toHaveText([/\/ 6 名/, /\/ 6 名/])
  await expect(page.locator('#map circle')).toHaveCount(6)
  await expect(page.locator('#order > div')).toHaveCount(6)
  await expect(page.locator('#order > div:first-child em')).toHaveText('领先')
  expect((await page.locator('#order .human span').allTextContents()).sort()).toEqual(['P1', 'P2'])
  expect(await speed(page, 1)).toBeGreaterThan(60)
  expect(await speed(page, 2)).toBeGreaterThan(60)
  await lap.driveUntil(() => lap.race.phase === 'finished')
  await lap.release()
  await status(page, 'finished')
  const result = page.locator('dialog[data-mode=result]')
  const names = await result.locator('tbody strong').allTextContents()
  expect([...names].sort()).toEqual(['AI 1', 'AI 2', 'AI 3', 'AI 4', 'P1', 'P2'])
  await expect(result.locator('h2')).toHaveText(`${names[0]} 获胜`)
  await result.getByRole('button', { name: '返回发车区' }).click()
  await page.locator('#setup').click()
  await page.locator('.opponents label').first().click()
  await expect(page.locator('#difficulty-field input:checked')).toBeDisabled()
  await page.getByRole('button', { name: '确认设置' }).click()
  await expect(page.locator('#map circle')).toHaveCount(2)
  expect(errors).toEqual([])
})

function selectOption(page: Page, name: string, value: string) {
  return page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()
}

test('each driver can preview, cancel, save and reset tyres, light modes and limits', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 1180, height: 740 })
  await load(page)
  await page.click('#garage-0')
  await expect(page.locator('#performance strong').nth(1)).toHaveText('3.04 秒')
  await selectOption(page, 'vehicle', 'amg')
  await page.click('#tune')
  const studio = page.locator('#studio canvas')
  const initial = await studio.screenshot()
  await selectOption(page, 'tyre', 'sport')
  await selectOption(page, 'lamps', 'on')
  await page.locator('#lock').press('End')
  await page.locator('#minimum').fill('140')
  await page.locator('#maximum').press('Home')
  await expect(page.locator('#maximum')).toHaveValue('80')
  await expect(page.locator('#performance strong').first()).toHaveText('80 km/h')
  await expect(page.locator('#performance')).toContainText('80–0')
  await expect(page.locator('#minimum')).toHaveValue('75')
  await expect(page.locator('#lock')).toHaveValue('40')
  expect(await changedFraction(page, initial, await studio.screenshot())).toBeGreaterThan(0.006)
  await page.click('#garage-options .action')
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3.*加速纹路胎/)
  await expect(page.locator('#garage-1')).toHaveAccessibleName(/竞速光头胎/)
  await page.click('#garage-1')
  await page.click('#tune')
  await selectOption(page, 'tyre', 'winter')
  await page.keyboard.press('Escape')
  await page.reload()
  await status(page, 'grid')
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3.*加速纹路胎/)
  await expect(page.locator('#garage-1')).toHaveAccessibleName(/竞速光头胎/)
  await page.click('#garage-0')
  await page.click('#tune')
  await expect(page.locator('#lock')).toHaveValue('40')
  await expect(page.locator('#minimum')).toHaveValue('75')
  await expect(page.locator('input[name=lamps]:checked')).toHaveValue('on')
  await page.click('[data-cmd=reset]')
  await expect(page.locator('#minimum')).toHaveValue('0')
  await expect(page.locator('#maximum')).toHaveValue('292')
  await expect(page.locator('#lock')).toHaveValue('32')
  await page.click('#garage-options .action')
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/竞速光头胎/)
})

test('night headlights illuminate the road independently and can return to auto at pause', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await load(page)
  await page.click('#setup')
  await selectOption(page, 'time', 'night')
  await page.keyboard.press('Escape')
  await expect(page.locator('#setup')).toHaveAccessibleName(/晴天 · 白天/)
  await page.click('#setup')
  await selectOption(page, 'time', 'night')
  await page.click('#options .action')
  await expect(page.locator('.light-toggle[aria-pressed=true]')).toHaveCount(2)
  const road = () => page.screenshot({ clip: { x: 104, y: 344, width: 388, height: 60 } })
  const on = await road()
  await page.keyboard.press('j')
  await expect(page.locator('#lamp-1')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('h')
  await expect(page.locator('#lamp-0')).toHaveAttribute('aria-pressed', 'false')
  expect(await changedFraction(page, on, await road())).toBeGreaterThan(0.35)
  await page.click('#start')
  await page.keyboard.press('Escape')
  await page.locator('.lamp-settings select').first().selectOption('auto')
  await page.click('.pause-list .action')
  await expect(page.locator('#lamp-0')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#lamp-1')).toHaveAttribute('aria-pressed', 'false')
  await page.click('#lamp-1')
  await expect(page.locator('#lamp-1')).toHaveAttribute('aria-pressed', 'true')
})

test('showers switch automatic lights with the track, respect a manual override and freeze on pause', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 904, height: 570 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.click('#setup')
  await selectOption(page, 'weather', 'showers')
  await page.click('#options .action')
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  const automatic = page.locator('#lamp-0')
  const manual = page.locator('#lamp-1')
  await expect(automatic).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Space')
  const advance = async (seconds: number) => {
    for (let i = 0; i < seconds * 4; i++) await page.clock.fastForward(250)
  }
  await advance(16)
  await expect(automatic).toHaveAttribute('aria-pressed', 'true')
  await expect(manual).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Space')
  const time = await page.locator('.p1 time').textContent()
  await page.clock.fastForward(60000)
  await page.keyboard.press('Space')
  expect(await page.locator('.p1 time').textContent()).toBe(time)
  await advance(32)
  // Rain has stopped at 45 s, but the track is still soaked.
  await expect(automatic).toHaveAttribute('aria-pressed', 'true')
  await advance(15)
  await expect(automatic).toHaveAttribute('aria-pressed', 'false')
  await expect(manual).toHaveAttribute('aria-pressed', 'false')
})

test('the offline game renders rain, snow and both cameras with the recommended compound', async ({
  page,
  context,
  browserName,
}) => {
  test.setTimeout(60000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (/shader error|feedback loop|INVALID_OPERATION/i.test(msg.text())) errors.push(msg.text())
  })
  await page.setViewportSize({ width: 1040, height: 670 })
  if (browserName === 'webkit') await context.route(/^https?:/, (route) => route.abort())
  else await context.setOffline(true)
  await load(page, offline)
  const course = () => page.screenshot({ clip: { x: 160, y: 199, width: 700, height: 166 } })
  let before = await course()
  for (const [weather, tyre] of [
    ['rain', '全雨胎'],
    ['snow', '雪地胎'],
    ['showers', '加速纹路胎'],
  ]) {
    await page.click('#setup')
    await selectOption(page, 'weather', weather)
    await expect(page.locator('#forecast')).toContainText(tyre)
    await page.click('#options .action')
    await expect(page.locator('.tyre-badge')).toHaveText([tyre, tyre])
    const next = await course()
    expect(await changedFraction(page, before, next)).toBeGreaterThan(0.5)
    before = next
  }
  await page.click('#solo')
  await page.click('#setup')
  await selectOption(page, 'weather', 'rain')
  await selectOption(page, 'time', 'night')
  await selectOption(page, 'opponents', '5')
  await page.click('#options .action')
  await page.click('#start')
  await page.keyboard.down('w')
  await status(page, 'racing')
  await expect.poll(() => speed(page, 1)).toBeGreaterThan(10)
  await page.keyboard.press('Shift+c')
  await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'chase')
  await page.keyboard.up('w')
  expect(errors).toEqual([])
})

test('cruise holds the selected speed, a brake input releases it and the other lane stays independent', async ({
  page,
}) => {
  await page.setViewportSize({ width: 980, height: 630 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.click('#garage-0')
  await page.click('#tune')
  await page.locator('#maximum').fill('80')
  await page.locator('#minimum').fill('60')
  await page.click('#garage-options .action')
  await page.keyboard.press('Space')
  await page.keyboard.down('w')
  await page.keyboard.down('ArrowUp')
  for (let j = 0; j < 30; j++) await page.clock.fastForward(250)
  expect(await speed(page, 1)).toBe(80)
  expect(await speed(page, 2)).toBeGreaterThan(100)
  await page.keyboard.up('w')
  await page.keyboard.up('ArrowUp')
  for (let j = 0; j < 13; j++) await page.clock.fastForward(250)
  expect(await speed(page, 1)).toBe(60)
  await page.keyboard.down('s')
  for (let j = 0; j < 6; j++) await page.clock.fastForward(250)
  await expect(page.locator('.p1 .gear')).toHaveText('R')
  await page.keyboard.up('s')
  for (let j = 0; j < 12; j++) await page.clock.fastForward(250)
  expect(await speed(page, 1)).toBe(0)
})

test('native fullscreen can be entered and exited from the grid', async ({ page }) => {
  await load(page)
  test.skip(!(await page.evaluate(() => document.fullscreenEnabled)), 'Fullscreen is unavailable')
  const button = page.locator('#fullscreen')
  await expect(button).toHaveAccessibleName('进入全屏')
  await button.click()
  await expect(button).toHaveAccessibleName('退出全屏')
  expect(await page.evaluate(() => document.fullscreenElement === document.documentElement)).toBe(true)
  await button.click()
  await expect(button).toHaveAccessibleName('进入全屏')
  expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true)
})

test.describe('touchscreen', () => {
  test.use({ hasTouch: true })

  test('each driver can change steering and camera stability before the race and from pause', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
    await page.goto('/?lang=en')
    await openTracks(page)
    const verify = async (mode: string, value: number) => {
      await expect(page.locator(`#drive-${mode}`)).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('#adjust-stability')).toHaveValue(String(value))
      await expect(page.locator('#adjust-stability')).toHaveAttribute('aria-valuetext', `${value}%`)
      await expect(page.locator('.camera-level output')).toHaveText(`${value}%`)
    }
    await page.locator('#inputs').tap()
    await expect(page.locator('#drive-label')).toHaveText('Driving mode')
    await verify('arcade', 100)
    await page.locator('#drive-simulation').tap()
    await page.locator('#adjust-stability').fill('82')
    await page.locator('#source-touch').tap()
    await verify('simulation', 82)
    await page.locator('#seat-1').tap()
    await verify('arcade', 100)
    await page.locator('#adjust-stability').fill('33')
    await page.locator('#inputs-done').tap()
    await page.reload()
    await openTracks(page)
    await page.locator('#inputs').tap()
    await verify('simulation', 82)
    await page.locator('#seat-1').tap()
    await verify('arcade', 33)
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      await expect(page.locator('.drive-settings')).toBeInViewport({ ratio: 0.99 })
      await expect
        .poll(() => page.locator('dialog').evaluate((d) => d.scrollWidth - d.clientWidth))
        .toBeLessThanOrEqual(1)
    }
    await page.locator('#inputs-done').tap()
    await page.locator('#track-next').tap()
    await page.locator('#car-start').tap()
    await status(page, 'racing')
    await page.locator('#pause').tap()
    await page.locator('[data-cmd="inputs"]').tap()
    await verify('simulation', 82)
    await page.locator('#drive-arcade').tap()
    await page.locator('#adjust-stability').fill('0')
    await page.locator('#inputs-done').tap()
    await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
    await page.locator('[data-cmd="inputs"]').tap()
    await verify('arcade', 0)
    await page.locator('#seat-1').tap()
    await verify('arcade', 33)
  })

  test('iPhone offers home screen guidance and preserves pause, audio and steering in landscape', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 874, height: 292 })
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: false })
      Object.defineProperty(document, 'fullscreenEnabled', { value: false })
    })
    await load(page)
    await page.locator('#solo').tap()
    await expect(page.locator('#fullscreen')).toHaveAttribute('aria-haspopup', 'dialog')
    await page.locator('#fullscreen').tap()
    await expect(page.locator('dialog')).toContainText('添加到主屏幕')
    await expect(page.locator('dialog')).toContainText('隐藏工具栏')
    for (const [width, height] of [
      [568, 212],
      [667, 265],
      [874, 292],
    ]) {
      await page.setViewportSize({ width, height })
      await expect
        .poll(() => page.locator('dialog').evaluate((d) => d.scrollHeight - d.clientHeight))
        .toBe(0)
    }
    await page.getByRole('button', { name: '知道了' }).tap()
    await page.locator('#start').tap()
    const height = () => page.locator('#track').evaluate((el) => el.getBoundingClientRect().height)
    await expect.poll(height).toBe(292)
    await expect(page.locator('.topbar .identity')).toBeHidden()
    await expect(page.locator('.p1 .joystick')).toBeVisible()
    await page.locator('#pause').tap()
    await page.locator('#pause-sound').tap()
    await expect(page.locator('#pause-sound')).toHaveAccessibleName('开启声音')
    await expect(page.locator('#pause-screen')).not.toHaveAttribute('aria-haspopup', 'dialog')
    await page.getByRole('dialog').getByRole('button', { name: '全屏驾驶指南' }).tap()
    await expect(page.locator('#dialog')).toHaveAttribute('data-mode', 'fullscreen')
    await page.getByRole('button', { name: '知道了' }).tap()
    await expect(page.locator('#dialog')).toHaveAttribute('data-mode', 'pause')
    await page.getByRole('button', { name: '继续比赛' }).tap()
    await status(page, 'racing')
    await page.setViewportSize({ width: 874, height: 402 })
    await expect.poll(height).toBe(402)
    await page.setViewportSize({ width: 402, height: 874 })
    await expect(page.locator('.topbar .identity')).toBeVisible()
    await expect(page.locator('#sound')).toHaveAccessibleName('开启声音')
    await page.locator('#pause').tap()
    await page.getByRole('button', { name: '返回发车区' }).tap()
    await expect(page.locator('#setup')).toBeVisible()
  })

  test('a Home Screen launch uses local assets and omits the redundant fullscreen control', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 874, height: 402 })
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
    await load(page)
    const manifest = await page
      .locator('link[rel="manifest"]')
      .evaluate((el: HTMLLinkElement) => el.href)
    const config = await (await request.get(manifest)).json()
    expect(config).toMatchObject({ start_url: './', scope: './', display: 'standalone' })
    for (const { src } of config.icons) {
      const file = await request.get(new URL(src, manifest).href)
      expect(file.headers()['content-type']).toContain('image/png')
    }
    await expect(page.locator('#fullscreen')).toBeHidden()
    await expect(page.locator('nav .divider')).toBeHidden()
    await page.locator('#start').tap()
    await expect(page.locator('#track')).toHaveCSS('height', '402px')
    await page.locator('#pause').tap()
    await expect(page.locator('#pause-screen')).toBeHidden()
    await expect(page.locator('#pause-sound')).toBeVisible()
  })

  async function point(page: Page, selector: string, id: number, fraction = 0.5) {
    const box = await page.locator(selector).boundingBox()
    if (!box) throw new Error(`Missing touch target ${selector}`)
    return { id, x: box.x + box.width * fraction, y: box.y + box.height / 2 }
  }

  test('touch steering is progressive, captures drags and releases on rotation', async ({ page }) => {
    await page.setViewportSize({ width: 1194, height: 834 })
    await load(page)
    await page.locator('#solo').tap()
    await page.locator('#help').tap()
    await expect(page.locator('dialog')).toContainText('摇杆')
    await page.getByRole('button', { name: '知道了' }).tap()
    const stick = page.locator('.p1 .joystick')
    const value = () => stick.getAttribute('aria-valuenow').then(Number)
    const centre = await point(page, '.p1 .joystick', 1)
    const right = await point(page, '.p1 .joystick', 1, 0.7)
    await page.mouse.move(centre.x, centre.y)
    await page.mouse.down()
    await expect(stick).toHaveClass(/down/)
    expect(await value()).toBe(0)
    await page.mouse.move(right.x, right.y)
    await expect.poll(value).toBeGreaterThan(10)
    expect(await value()).toBeLessThan(70)
    await page.mouse.move(right.x + 180, right.y - 50)
    await expect.poll(value).toBe(100)
    await page.locator('.p1 .pedals .brake').tap()
    await expect.poll(value).toBe(100)
    await page.mouse.up()
    await expect.poll(value).toBe(0)
    await page.keyboard.down('ArrowLeft')
    await expect.poll(value).toBe(-100)
    await page.keyboard.up('ArrowLeft')
    const gas = await point(page, '.p1 .pedals .gas', 2)
    const brake = await point(page, '.p1 .pedals .brake', 2)
    await page.mouse.move(gas.x, gas.y)
    await page.mouse.down()
    await expect(page.locator('.p1 .gas.down')).toBeVisible()
    await page.mouse.move(brake.x, brake.y)
    await expect(page.locator('.p1 .key.brake.down')).toBeVisible()
    await page.setViewportSize({ width: 834, height: 1194 })
    await expect(page.locator('.keys .down')).toHaveCount(0)
    await page.mouse.up()
  })

  test('a held turn allows sliding from gas to brake without lifting', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Multiple contact input uses Chromium touch events')
    await page.setViewportSize({ width: 874, height: 292 })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { left: 62, right: 62, bottom: 21, top: 0 },
    })
    await load(page)
    await page.locator('#solo').tap()
    await page.locator('#start').tap()
    const turn = await point(page, '.p1 .joystick', 1, 0.36)
    const gas = await point(page, '.p1 .gas', 2)
    const brake = await point(page, '.p1 .key.brake', 2)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [turn, gas] })
    await status(page, 'racing')
    for (const selector of ['.joystick', '.pedals', '.position', '.lap-box', '.speedo', '#map']) {
      const box = await page.locator(`.p1 ${selector}, main > ${selector}`).boundingBox()
      if (!box) throw new Error(`Missing ${selector}`)
      expect(box.x, selector).toBeGreaterThanOrEqual(61)
      expect(box.x + box.width, selector).toBeLessThanOrEqual(813)
    }
    await expect.poll(() => speed(page, 1)).toBeGreaterThan(25)
    const before = await speed(page, 1)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [turn, brake] })
    await expect(page.locator('.p1 .key.brake')).toHaveClass(/down/, { timeout: 1000 })
    await expect(page.locator('.p1 .gas')).not.toHaveClass(/down/)
    await expect(page.locator('.p1 .key.left')).toHaveClass(/down/)
    await expect.poll(() => speed(page, 1)).toBeLessThan(before - 5)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.locator('.key.down')).toHaveCount(0)
  })

  test('portrait brake overrides a held throttle, and dragging off the pedals coasts', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Multiple contact input uses Chromium touch events')
    await page.setViewportSize({ width: 390, height: 844 })
    await load(page)
    const cdp = await page.context().newCDPSession(page)
    const right = await point(page, '.p2 .joystick', 1, 0.82)
    const gas = await point(page, '.p2 .gas', 2)
    const brake = await point(page, '.p2 .key.brake', 3)
    expect(gas.y).toBeLessThan(brake.y)
    const touchPoints = [right, gas, brake]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    await expect(page.locator('.p2 .key.brake.down,.p2 .joystick.down')).toHaveCount(2)
    await expect(page.locator('.p2 .gas.down')).toHaveCount(0)
    touchPoints[2] = { ...brake, x: 120 }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
    await expect(page.locator('.p2 .gas.down')).toHaveCount(1)
    touchPoints[1] = { ...brake, id: gas.id }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
    await expect(page.locator('.p2 .key.brake.down')).toHaveCount(1)
    touchPoints[1] = { ...gas, y: gas.y - 150 }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
    await expect(page.locator('.p1 .down, .pedals .down')).toHaveCount(0)
    await expect(page.locator('.p2 .joystick.down')).toHaveCount(1)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.locator('.keys .down')).toHaveCount(0)
  })

  test('tyre controls, ranges and confirm fit phone portrait and landscape', async ({ page }) => {
    await load(page)
    await page.locator('#garage-0').tap()
    await page.locator('#tune').tap()
    for (const [width, height] of [
      [320, 480],
      [320, 568],
      [480, 320],
      [568, 320],
      [375, 667],
      [812, 375],
      [390, 844],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height })
      const fits = await page.locator('dialog').evaluate((d) => {
        const box = d.getBoundingClientRect()
        return [...d.querySelectorAll('#tuning label,.slider,.action,#tune,.close')].every((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.width > 0 &&
            r.top >= box.top &&
            r.bottom <= box.bottom &&
            r.left >= box.left &&
            r.right <= box.right
          )
        })
      })
      expect(fits, `${width}×${height}`).toBe(true)
    }
  })
  test('the guide legend, switch and confirmation fit small screens without scrolling', async ({
    page,
  }) => {
    await load(page)
    await page.locator('#setup').tap()
    for (const [width, height] of [
      [320, 480],
      [320, 568],
      [480, 320],
      [568, 320],
      [360, 640],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height })
      const fits = await page.locator('dialog').evaluate((dialog) => {
        const box = dialog.getBoundingClientRect()
        const parts = [...dialog.querySelectorAll('.guide-key span,#guide-option,.action')]
        return parts.every((part) => {
          const r = part.getBoundingClientRect()
          return r.width > 0 && r.top >= box.top && r.bottom <= box.bottom && r.right <= box.right
        })
      })
      expect(fits, `${width}×${height}`).toBe(true)
    }
  })

  test('solo touch settings and garage work across a portrait to landscape rotation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await load(page)
    await page.locator('#solo').tap()
    await page.locator('#garage-0').tap()
    await page.locator('.models label').nth(2).tap()
    await expect(page.locator('#vehicle-info h3')).toHaveText('Lamborghini Huracán GT3 EVO2')
    await page.getByRole('button', { name: '确认选车' }).tap()
    await expect(page.locator('#garage-0')).toContainText('Huracán GT3 EVO2')
    await page.locator('#ai-settings').tap()
    await page.setViewportSize({ width: 844, height: 390 })
    await page.locator('#guide-option').tap()
    await page.locator('.opponents label').first().tap()
    await page.locator('.difficulty label').first().tap()
    await page.getByRole('button', { name: '确认设置' }).tap()
    await expect(page.locator('#ai-settings')).toContainText('AI × 1 · 入门')
    await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'false')
    await page.locator('#start').tap()
    await status(page, 'racing')
    await expect(page.locator('.player:visible')).toHaveCount(1)
    await expect(page.locator('#map circle')).toHaveCount(2)
    await expect(page.locator('.p1 .gas')).toBeVisible()
    await page.locator('#camera-0').tap()
    await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'windshield')
    await page.locator('#camera-0').tap()
    await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'bumper')
    await page.locator('#camera-0').tap()
    await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'chase')
    await page.locator('#camera-0').tap()
    await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'cockpit')
    await page.locator('#pause').tap()
    await page.locator('#guide-option').tap()
    await expect(page.locator('#guide-option')).toBeChecked()
    await page.getByRole('button', { name: '返回发车区' }).tap()
    await page.locator('#duel').tap()
    await expect(page.locator('.player:visible')).toHaveCount(2)
  })
  for (const mode of ['grid', 'racing'] as const) {
    test(`portrait and landscape controls stay clear of the ${mode} HUD`, async ({ page }) => {
      await load(page)
      if (mode === 'grid') {
        await page.keyboard.press('h')
        await page.keyboard.press('j')
        await expect(page.locator('.setup-tag:visible')).toHaveCount(2)
      }
      if (mode === 'racing') await page.locator('#camera-1').tap()
      if (mode === 'racing') {
        await page.locator('#start').tap()
        await status(page, 'racing')
      }
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [480, 320],
        [568, 320],
        [667, 375],
        [874, 292],
        [874, 402],
        [844, 390],
        [768, 1024],
        [1024, 1366],
        [1280, 720],
        [1920, 1080],
      ]) {
        await page.setViewportSize({ width, height })
        const result = await page.evaluate((mode) => {
          if (mode === 'racing') {
            // Simultaneously show the long variants of transient race messages.
            const sample = {
              turn: '右弯 · 刹车',
              position: '第 2 名 · 4382 m',
              feedback: '第 2 圈  00:34.432',
              speed: '295',
            }
            for (const [name, message] of Object.entries(sample)) {
              for (const node of document.querySelectorAll<HTMLElement>(`.player .${name}`)) {
                node.hidden = false
                node.textContent = message
              }
            }
          }
          // In portrait the running order spans the blank space on both sides of the map.
          const selector =
            '.camera-switch,.rear-view,.setup-tag,.player[data-view="cockpit"] .mirror-space,.player .key,.joystick,#city-go,#start,.speedo,#setup,.lap-box,.clock,nav button,.brand,.modes,.car-pick,#ai-settings,#order > div,.position,.turn,.feedback,#map'
          const nodes = [...document.querySelectorAll(selector)].filter(
            (node) => node.getClientRects().length,
          )
          return nodes.flatMap((el, i) => {
            const a = el.getBoundingClientRect()
            const name = el.id || el.className
            const side = el.closest('.player')?.getBoundingClientRect()
            if (el.matches('.key,.joystick')) {
              if (a.width < 44 || a.height < 44) return [`${name} too small`]
              if (!el.contains(document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2)))
                return [`${name} cannot be pressed`]
            }
            if (
              a.left < 0 ||
              a.top < 0 ||
              a.right > innerWidth ||
              a.bottom > innerHeight ||
              (side && (a.left < side.left || a.right > side.right))
            )
              return [`${name} outside`]
            return nodes
              .slice(i + 1)
              .filter((o) => {
                const b = o.getBoundingClientRect()
                return (
                  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
                )
              })
              .map((o) => `${name} overlaps ${o.id || o.className}`)
          })
        }, mode)
        expect(result, `${width}×${height}`).toEqual([])
      }
    })
  }

  test('two drivers can steer, use pedals and look back with six simultaneous touch points', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Multiple contact input uses Chromium touch events')
    await page.setViewportSize({ width: 844, height: 390 })
    await load(page)
    await page.locator('#start').tap()
    const cdp = await page.context().newCDPSession(page)
    const touchPoints = [
      await point(page, '.p1 .joystick', 1, 0.85),
      await point(page, '.p1 .gas', 2),
      await point(page, '.p2 .joystick', 3, 0.15),
      await point(page, '.p2 .gas', 4),
      await point(page, '#rear-0', 5),
      await point(page, '#rear-1', 6),
    ]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    await expect(page.locator('.joystick.down,.gas.down')).toHaveCount(4)
    await expect(page.locator('.player[data-rear]')).toHaveCount(2)
    await expect(page.locator('.p1 .right.down,.p2 .left.down')).toHaveCount(2)
    await status(page, 'racing')
    await expect.poll(() => speed(page, 1)).toBeGreaterThan(15)
    await expect.poll(() => speed(page, 2)).toBeGreaterThan(15)
    touchPoints[1] = await point(page, '.p1 .key.brake', 2)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
    await expect(page.locator('.p1 .key.brake.down,.p2 .gas.down,.joystick.down')).toHaveCount(4)
    await expect(page.locator('.p1 .gas.down,.p2 .key.brake.down')).toHaveCount(0)
    await expect(page.locator('.player[data-rear]')).toHaveCount(2)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(page.locator('.keys .down, .player[data-rear], .rear-view.down')).toHaveCount(0)
  })
})
