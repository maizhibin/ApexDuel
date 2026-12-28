import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'
import { openGrid } from './navigation.ts'

const choose = (page: Page, name: string, value: string | number) =>
  page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()
const state = (page: Page) => page.evaluate(() => JSON.parse(localStorage['apex.garage.v1']).setup)
const confirm = '#garage-options .action'
const grid = (page: Page) => openGrid(page)

async function paint(page: Page, id: number, primary: string, accent: string, number: string) {
  await page.click(`#garage-${id}`)
  await choose(page, 'vehicle', id === 0 ? 'formula' : 'nova')
  await page.click('#paint')
  await choose(page, 'pattern', id === 0 ? 1 : 4)
  await page.click('[data-edit=primaryColor]')
  await page.fill('#paint-code', primary)
  await page.keyboard.press('Enter')
  await page.click('[data-color=accentColor]')
  await page.fill('#paint-code', accent)
  await page.click('#number-code')
  await page.fill('#number-code', number)
  await page.keyboard.press('Enter')
  await expect(page.locator('#race-number')).toHaveValue(String(Number(number)))
}

type Audit = { geometry: number; textures: number; studio: string[]; track: string[] }
const audit = (page: Page) =>
  page.evaluate(() => (window as typeof window & { paintAudit: Audit }).paintAudit)

// Observe digit-bearing wing maps actually uploaded to each WebGL context,
// independently of the garage labels, which update even when a mesh is stale.
test('editable colours and race numbers reach the studio and track without rebuilding on every drag', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.addInitScript(() => {
    localStorage.setItem('apex.view.0', 'chase')
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    const stats: Audit = { geometry: 0, textures: 0, studio: [], track: [] }
    Object.assign(window, { paintAudit: stats })
    const maps = new WeakMap<HTMLCanvasElement, string>()
    const ctx = CanvasRenderingContext2D.prototype
    const fill = ctx.fillText
    ctx.fillText = function (...args) {
      if (this.canvas.width === 1024 && this.canvas.height === 128 && /^\d\d$/.test(args[0]))
        maps.set(this.canvas, args[0])
      return fill.call(this, ...args)
    }
    const gl = WebGL2RenderingContext.prototype
    const createBuffer = gl.createBuffer
    const createTexture = gl.createTexture
    const studio = (c: WebGL2RenderingContext) =>
      c.canvas instanceof HTMLCanvasElement && c.canvas.parentElement?.id === 'studio'
    gl.createBuffer = function () {
      if (studio(this)) stats.geometry++
      return createBuffer.call(this)
    }
    gl.createTexture = function () {
      if (studio(this)) stats.textures++
      return createTexture.call(this)
    }
    for (const method of ['texImage2D', 'texSubImage2D'] as const) {
      const upload = gl[method]
      gl[method] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
        const image = args.at(-1)
        const number = image instanceof HTMLCanvasElement && maps.get(image)
        if (number && this.canvas instanceof HTMLCanvasElement) {
          if (studio(this)) stats.studio.push(number)
          if (this.canvas.id === 'track') stats.track.push(number)
        }
        Reflect.apply(upload, this, args)
      }
    }
  })
  await page.goto('/')
  await grid(page)
  await paint(page, 0, '222651', '#FBBC3A', '71')
  await expect.poll(async () => (await audit(page)).studio).toContain('71')
  const before = await audit(page)
  expect(before.geometry).toBeGreaterThan(0)
  const photo = () => page.locator('#studio canvas').screenshot()
  const prior = await photo()
  await page.click('#swap-paints')
  await expect(page.locator('#paint-code')).toHaveValue('#222651')
  expect(prior.equals(await photo())).toBe(false)
  await page.click('#swap-paints')
  await page.click('#number-code')
  await page.fill('#number-code', '00')
  await expect(page.locator('#number-code')).toHaveAttribute('aria-invalid', 'true')
  await page.keyboard.press('Enter')
  await expect(page.locator('#number-code')).toHaveValue('71')
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await audit(page)).studio).toContain('72')
  expect(await audit(page)).toMatchObject({ geometry: before.geometry, textures: before.textures })
  await page.click('#tune')
  await page.click('[data-cmd=reset]')
  await page.click(confirm)
  await expect.poll(async () => (await audit(page)).track).toContain('72')
  await paint(page, 1, '#F82759', '51DDE6', '08')
  await page.click(confirm)
  await expect.poll(async () => (await audit(page)).track).toContain('08')
  const saved = await state(page)
  expect(saved[0]).toMatchObject({
    primaryColor: '#222651',
    accentColor: '#fbbc3a',
    raceNumber: 72,
    pattern: 1,
  })
  expect(saved[1]).toMatchObject({
    primaryColor: '#f82759',
    accentColor: '#51dde6',
    raceNumber: 8,
    pattern: 4,
  })
  await page.reload()
  await grid(page)
  expect((await audit(page)).track).toEqual(expect.arrayContaining(['72', '08']))
  await page.click('#garage-1')
  await page.click('#paint')
  await page.click('[data-edit=raceNumber]')
  await expect(page.locator('#number-code')).toHaveValue('08')
  await page.click('#restore-paint')
  await expect(page.locator('#paint-name')).toHaveText('极光蓝')
  await expect(page.locator('#number-preview')).toHaveText('02')
  await page.keyboard.press('Escape')
  expect(await state(page)).toEqual(saved)
  await page.click('#garage-1')
  await page.click('#paint')
  await choose(page, 'paint', 9)
  await expect(page.locator('#number-preview')).toHaveText('08')
  await page.click('#tune')
  await choose(page, 'tyre', 'wet')
  await page.getByRole('switch', { name: 'ABS 防抱死' }).click()
  await page.click('#paint')
  await page.click('[data-edit=primaryColor]')
  await page.click('#restore-paint')
  await page.click(confirm)
  const restored = await state(page)
  expect(restored[0]).toEqual(saved[0])
  expect(restored[1]).toMatchObject({ paint: 1, pattern: 0, tyre: 'wet', abs: false, tcs: true })
  for (const key of ['raceNumber', 'primaryColor', 'accentColor'])
    expect(restored[1]).not.toHaveProperty(key)
})

test.describe('standalone touch paint editor', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('all controls fit after rotation and the D-pad can edit both a colour and number', async ({
    page,
  }) => {
    test.setTimeout(45000)
    await page.addInitScript(() => {
      const pad = {
        id: 'Test',
        index: 0,
        mapping: 'standard',
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
      }
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
    })
    await page.goto(pathToFileURL(resolve('dist/APEX-DUEL.html')).href)
    await grid(page)
    await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
    const press = (...keys: number[]) =>
      page.evaluate(async (keys) => {
        const buttons = navigator.getGamepads()[0]?.buttons
        if (!buttons) throw new Error('missing gamepad')
        for (const key of keys)
          for (const pressed of [true, false]) {
            Object.assign(buttons[key], { pressed, touched: pressed, value: Number(pressed) })
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          }
      }, keys)
    await page.tap('#garage-0')
    await page.tap('#paint')
    await page.tap('[data-edit=primaryColor]')
    await expect(page.locator('#hue')).toBeFocused()
    const colour = await page.inputValue('#paint-code')
    await press(14)
    await expect(page.locator('#paint-code')).not.toHaveValue(colour)
    await press(13, 13, 13, 15)
    await expect(page.locator('#race-number')).toBeFocused()
    await expect(page.locator('#number-code')).toHaveValue('02')
    for (const [width, height] of [
      [320, 480],
      [390, 844],
      [568, 260],
      [568, 284],
      [568, 320],
      [844, 390],
      [874, 292],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height })
      const outside = await page.locator('dialog').evaluate((d) => {
        const box = d.getBoundingClientRect()
        if (d.scrollHeight > d.clientHeight + 1) return ['dialog scroll']
        return [
          ...d.querySelectorAll(
            '#paint-editor button,#paint-editor input,.action,#studio,#global-livery,[data-scheme]',
          ),
        ]
          .filter((n) => {
            const r = n.getBoundingClientRect()
            return (
              !r.width ||
              !r.height ||
              r.top < box.top ||
              r.left < box.left ||
              r.right > box.right + 1 ||
              r.bottom > box.bottom + 1
            )
          })
          .map((n) => n.id || n.className)
      })
      expect(outside, `${width}×${height}`).toEqual([])
    }
    await page.tap('[data-color=accentColor]')
    await page.tap('#hue', { position: { x: 83, y: 12 } })
    await page.tap('#back-to-paints')
    await choose(page, 'pattern', 2)
    await press(9)
    await expect(page.locator('dialog')).toBeHidden()
    await expect(page.locator('#garage-0')).toHaveAccessibleName(/自定义.*破风.*#02/)
  })
})
