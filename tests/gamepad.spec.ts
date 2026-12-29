import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'
import { circuits } from '../src/game/circuit.ts'
import { makeRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { keyboardRace } from './drive-lap.ts'
import { openGrid } from './navigation.ts'

const offline = pathToFileURL(resolve('dist/APEX-DUEL.html')).href
type Change = { axes?: Record<number, number>; buttons?: Record<number, number> }
declare global {
  interface Window {
    connectPad: (index: number, standard?: boolean) => void
    changePad: (index: number, changes: Change) => void
    removePad: (index: number) => void
    effects: { index: number; type: string; options?: GamepadEffectParameters }[]
  }
}

async function load(page: Page, url = '/') {
  await page.addInitScript(() => {
    const pads: ({
      index: number
      axes: number[]
      buttons: GamepadButton[]
      connected: boolean
    } | null)[] = []
    window.effects = []
    Object.defineProperty(navigator, 'getGamepads', { value: () => pads })
    window.connectPad = (index, standard = true) => {
      const device = {
        index,
        id: standard ? 'Two identical pads' : 'Receiver <untrusted>',
        mapping: standard ? 'standard' : '',
        connected: true,
        axes: standard ? [0, 0, 0, 0] : [0, 0, -1, 1],
        buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
        vibrationActuator: {
          effects: ['dual-rumble', 'trigger-rumble'],
          async playEffect(type: string, options: GamepadEffectParameters) {
            window.effects.push({ index, type, options })
            return 'complete'
          },
          async reset() {
            window.effects.push({ index, type: 'reset' })
          },
        },
      }
      pads[index] = device
      window.dispatchEvent(new Event('gamepadconnected'))
    }
    window.removePad = (index) => {
      pads[index] = null
    }
    window.changePad = (i, { buttons, axes }) => {
      const pad = pads[i]
      if (!pad) throw new Error('Test pad disconnected')
      for (const [axis, value] of Object.entries(axes ?? {})) pad.axes[Number(axis)] = value
      for (const [button, value] of Object.entries(buttons ?? {}))
        pad.buttons[Number(button)] = { value, pressed: value >= 0.5, touched: value > 0 }
    }
  })
  await page.goto(url)
  await openGrid(page)
}

async function input(page: Page, index: number, changes: Change) {
  await page.evaluate(
    async ({ index, changes }) => {
      window.changePad(index, changes)
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    },
    { index, changes },
  )
}
async function press(page: Page, i: number, key: number) {
  await input(page, i, { buttons: { [key]: 1 } })
  await input(page, i, { buttons: { [key]: 0 } })
}
const speed = (page: Page, id: number) => page.locator(`#panel-${id} .speed`).textContent().then(Number)
const source = (page: Page, id: number, mode: string) =>
  expect(page.locator(`#panel-${id}`)).toHaveAttribute('data-input', mode)
async function status(page: Page, name: string) {
  if (name === 'grid') return openGrid(page)
  await expect(page.locator('body')).toHaveAttribute('data-status', name, { timeout: 8000 })
}

test('two identical controllers in sparse slots start a duel, modulate speed and issue independent shortcuts', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => {
    window.connectPad(0)
    window.connectPad(2)
  })
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '2')
  await input(page, 2, { axes: { 0: 0.054 }, buttons: { 7: 0.021 } })
  await source(page, 1, 'keyboard')
  await input(page, 0, { buttons: { 7: 1 } })
  await input(page, 2, { buttons: { 7: 0.46 } })
  await source(page, 0, 'pad')
  await source(page, 1, 'pad')
  await expect(page.locator('.pad-hint:visible span')).toHaveText(['1', '3'])
  await press(page, 0, 0)
  await status(page, 'countdown')
  const first = await page.locator('#panel-0').getAttribute('data-view')
  await input(page, 2, { buttons: { 3: 1 } })
  const camera = await page.locator('#panel-1').getAttribute('data-view')
  expect(camera).toBe('cockpit')
  await expect(page.locator('#panel-0')).toHaveAttribute('data-view', first ?? '')
  await press(page, 0, 2)
  await expect(page.locator('#lamp-0')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#lamp-1')).toHaveAttribute('aria-pressed', 'false')
  await press(page, 2, 5)
  await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'false')
  await status(page, 'racing')
  await expect(page.locator('#panel-1')).toHaveAttribute('data-view', camera ?? '')
  await expect.poll(() => speed(page, 1)).toBeGreaterThan(11)
  expect(await speed(page, 0)).toBeGreaterThan((await speed(page, 1)) * 1.4)
  await input(page, 0, { buttons: { 6: 1 } })
  await expect.poll(() => speed(page, 0)).toBe(0)
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.effects.some((e) => e.index === 0 && (e.options?.leftTrigger ?? 0) > 0),
      ),
    )
    .toBe(true)
  await expect(page.locator('.p1 .gear')).toHaveText('N')
  await input(page, 0, { buttons: { 7: 0 } })
  await expect(page.locator('.p1 .gear')).toHaveText('R')
  await press(page, 2, 9)
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  await press(page, 2, 9)
  await expect(page.locator('dialog')).toBeHidden()
})

async function slowCameraFrames(page: Page) {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await page.addInitScript(() => {
    // Force a long interval between frames without blocking Gamepad API updates.
    window.requestAnimationFrame = (fn) => window.setTimeout(() => fn(performance.now()), 100)
    window.cancelAnimationFrame = window.clearTimeout
  })
  await load(page)
  await page.evaluate(() => {
    window.connectPad(0)
    window.connectPad(2)
  })
  await page.clock.runFor(200)
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '2')
  return () =>
    page.locator('.player').evaluateAll((els) => els.map((el) => el.getAttribute('data-view')))
}

test('the right stick and R3 change only their own rendered view and leave the selected camera intact', async ({
  page,
}) => {
  const views = await slowCameraFrames(page)
  const original = await views()
  // Sample the 3D scene away from the HUD. The grid is otherwise static.
  const center = (seat: number) =>
    page.screenshot({ clip: { x: 202 + 720 * seat, y: 335, width: 316, height: 200 } })
  const first = await center(0)
  const second = await center(1)
  await page.evaluate(() => window.changePad(0, { axes: { 2: 1, 3: -0.4 } }))
  await page.clock.runFor(500)
  const side = await center(0)
  expect(side.equals(first)).toBe(false)
  expect((await center(1)).equals(second)).toBe(true)
  await page.evaluate(() => window.changePad(2, { buttons: { 11: 1 } }))
  await page.clock.runFor(100)
  expect((await center(1)).equals(second)).toBe(false)
  expect((await center(0)).equals(side)).toBe(true)
  await page.evaluate(() => {
    window.changePad(0, { axes: { 2: 0, 3: 0 } })
    window.changePad(2, { buttons: { 11: 0 } })
  })
  await page.clock.runFor(500)
  expect((await center(0)).equals(first)).toBe(true)
  expect((await center(1)).equals(second)).toBe(true)
  expect(await views()).toEqual(original)
})

test('quick camera taps between slow frames count once, held buttons and other seats stay independent', async ({
  page,
}) => {
  const views = await slowCameraFrames(page)
  await page.evaluate(() => window.changePad(2, { buttons: { 4: 1 } }))
  for (const next of ['windshield', 'bumper', 'chase', 'cockpit']) {
    await page.evaluate(() => window.changePad(0, { buttons: { 3: 1, 7: 0.6 } }))
    await page.clock.runFor(36)
    await page.evaluate(() => window.changePad(0, { buttons: { 3: 0 } }))
    await page.clock.runFor(64)
    expect(await views()).toEqual([next, 'bumper'])
  }
  await page.evaluate(() => window.changePad(0, { buttons: { 3: 1, 4: 1 } }))
  await page.clock.runFor(200)
  expect(await views()).toEqual(['windshield', 'bumper'])
  await page.keyboard.press('Shift+c')
  await page.keyboard.press('m')
  expect(await views()).toEqual(['cockpit', 'chase'])
  // A tap waiting for the next frame must not leak across a pause.
  await page.keyboard.press('Space')
  await page.evaluate(() => window.changePad(0, { buttons: { 3: 0, 4: 0 } }))
  await page.clock.runFor(30)
  await page.evaluate(() => window.changePad(0, { buttons: { 3: 1 } }))
  await page.clock.runFor(30)
  await page.evaluate(() => window.changePad(0, { buttons: { 3: 0 } }))
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  await page.keyboard.press('Escape')
  await page.clock.runFor(200)
  await expect(page.locator('dialog')).toBeHidden()
  expect(await views()).toEqual(['cockpit', 'chase'])
})

test('resume ignores camera buttons held in pause and catches new taps before the first frame', async ({
  page,
}) => {
  const views = await slowCameraFrames(page)
  await page.keyboard.press('Space')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  // P1 holds Y after the last menu frame. P2 taps LB just after Escape.
  await page.evaluate(() => window.changePad(0, { buttons: { 3: 1 } }))
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toBeHidden()
  await page.evaluate(() => window.changePad(2, { buttons: { 4: 1 } }))
  await page.clock.runFor(36)
  await page.evaluate(() => window.changePad(2, { buttons: { 4: 0 } }))
  await page.clock.runFor(164)
  expect(await views()).toEqual(['cockpit', 'bumper'])

  // Resume from inside the gamepad poll itself. A fresh 36 ms tap must
  // count once, even though there is no driving frame until 100 ms later.
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.changePad(0, { buttons: { 3: 0, 9: 1 } }))
  await page.clock.runFor(100)
  await expect(page.locator('dialog')).toBeHidden()
  await page.evaluate(() => window.changePad(0, { buttons: { 9: 0, 3: 1 } }))
  await page.clock.runFor(36)
  await page.evaluate(() => window.changePad(0, { buttons: { 3: 0 } }))
  await page.clock.runFor(164)
  expect(await views()).toEqual(['windshield', 'bumper'])
})

test('a new trigger press immediately after settings closes works while a held preview stays blocked', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => {
    window.connectPad(0)
    window.connectPad(1)
  })
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '2')
  await page.click('#inputs')
  await page.click('#source-pad')
  await page.click('#seat-1')
  await page.click('#source-pad')
  await input(page, 1, { buttons: { 7: 1 } })
  await expect(page.locator('.rt output')).toHaveText('100%')
  await page.evaluate(() => {
    document.getElementById('inputs-done')?.click()
    window.changePad(0, { buttons: { 7: 0.8, 9: 1 } })
  })
  await status(page, 'countdown')
  await input(page, 0, { buttons: { 9: 0 } })
  await status(page, 'racing')
  await expect.poll(() => speed(page, 0)).toBeGreaterThan(10)
  expect(await speed(page, 1)).toBe(0)
  await input(page, 1, { buttons: { 7: 0 } })
  await input(page, 1, { buttons: { 7: 1 } })
  await expect.poll(() => speed(page, 1)).toBeGreaterThan(10)
})

test('simultaneous camera and lamp presses apply to both cars while shared actions run once', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => {
    window.connectPad(0)
    window.connectPad(1)
  })
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '2')
  await page.evaluate(() => {
    for (const i of [0, 1]) window.changePad(i, { buttons: { 2: 1, 3: 1, 5: 1, 9: 1 } })
  })
  await status(page, 'countdown')
  await expect(page.locator('#panel-0')).toHaveAttribute('data-view', 'windshield')
  await expect(page.locator('#panel-1')).toHaveAttribute('data-view', 'cockpit')
  await expect(page.locator('.light-toggle[aria-pressed="true"]')).toHaveCount(2)
  await expect(page.locator('#guide')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('dialog')).toBeHidden()
})

test('a single pad can take P2, hot unplug pauses only the active driver, replug cannot latch an old trigger', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => window.connectPad(1))
  await page.click('#inputs')
  await page.click('#seat-1')
  await page.click('#source-pad')
  await expect(page.locator('#pad-device')).toHaveValue('1')
  await page.click('#inputs-done')
  await source(page, 0, 'keyboard')
  await source(page, 1, 'pad')
  await press(page, 1, 9)
  await page.keyboard.down('w')
  await input(page, 1, { buttons: { 7: 1 } })
  await status(page, 'racing')
  await expect.poll(() => speed(page, 1)).toBeGreaterThan(20)
  expect(await speed(page, 0)).toBeGreaterThan(10)
  await page.evaluate(() => window.removePad(1))
  await expect(page.locator('#lost-pad')).toContainText('P2')
  await page.keyboard.up('w')
  await page.evaluate(() => {
    window.connectPad(3)
    window.changePad(3, { buttons: { 7: 1 } })
  })
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  const before = await speed(page, 1)
  await page.locator('.pause-list .action').click()
  await expect.poll(() => speed(page, 1)).toBeLessThan(before - 1)
  await input(page, 3, { buttons: { 7: 0 } })
  await input(page, 3, { buttons: { 7: 1 } })
  await expect.poll(() => speed(page, 1)).toBeGreaterThan(before + 2)
  await source(page, 0, 'keyboard')
  await source(page, 1, 'pad')
})

test('P2 regains its controller after solo but cannot take over P1 on a mid-race disconnect', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => window.connectPad(1))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  await page.click('#inputs')
  await page.click('#seat-1')
  await page.click('#source-pad')
  await page.click('#inputs-done')
  await source(page, 1, 'pad')
  await page.click('#solo')
  await input(page, 1, { buttons: { 7: 0.7 } })
  await source(page, 0, 'pad')
  await input(page, 1, { buttons: { 7: 0 } })
  await page.click('#duel')
  await source(page, 1, 'pad')
  await source(page, 0, 'keyboard')
  await page.evaluate(() => window.connectPad(3))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '2')
  await press(page, 3, 9)
  await status(page, 'countdown')
  await source(page, 0, 'pad')
  await page.evaluate(() => window.removePad(1))
  await expect(page.locator('#lost-pad')).toContainText('P2')
  await source(page, 0, 'pad')
  await source(page, 1, 'keyboard')
  await expect(page.locator('#panel-0 .pad-hint span')).toHaveText('4')
})

test('offline allocations swap and preferences persist separately, preview reads analog input and tests the selected motor', async ({
  page,
}) => {
  await load(page, offline)
  await page.evaluate(() => {
    window.connectPad(0)
    window.connectPad(1)
  })
  await page.click('#inputs')
  await page.locator('#pad-device').selectOption('1')
  await input(page, 1, { axes: { 0: -1 }, buttons: { 6: 0.37, 7: 0.79 } })
  await expect(page.locator('#pad-angle')).toHaveText('转向 左100%')
  await expect(page.locator('.lt output')).toHaveText('35%')
  await expect(page.locator('.rt output')).toHaveText('78%')
  await page.click('#pad-test')
  await expect(page.locator('#pad-test')).toHaveText('测试完成')
  expect(await page.evaluate(() => window.effects[0].index)).toBe(1)
  await page.locator('#adjust-dead').press('End')
  await page.locator('#adjust-vibration').press('Home')
  await expect(page.locator('#pad-test')).toBeDisabled()
  await page.click('#seat-1')
  await expect(page.locator('#pad-device')).toHaveValue('0')
  await expect(page.locator('#adjust-dead')).toHaveValue('8')
  await page.click('#source-touch')
  await page.click('#inputs-done')
  await expect(page.locator('.p2 .joystick')).toBeVisible()
  await page.reload()
  await status(page, 'grid')
  await source(page, 1, 'touch')
  await page.click('#inputs')
  await expect(page.locator('#adjust-dead')).toHaveValue('30')
  await page.click('#pad-reset')
  await expect(page.locator('#adjust-dead')).toHaveValue('8')
})

test('an unrecognised receiver is inert until calibrated, including inverted axes and local recall', async ({
  page,
}) => {
  await load(page)
  await page.click('#solo')
  await page.evaluate(() => window.connectPad(0, false))
  await input(page, 0, { buttons: { 0: 1 } })
  await status(page, 'grid')
  await input(page, 0, { buttons: { 0: 0 } })
  await page.click('#inputs')
  await expect(page.locator('#input-config untrusted')).toHaveCount(0)
  await page.click('#calibrate')
  await expect(page.locator('#instruction')).toContainText('最右')
  for (const [axis, max, zero] of [
    [1, -1, 0],
    [2, 1, -1],
    [3, -1, 1],
  ]) {
    await input(page, 0, { axes: { [axis]: max } })
    await input(page, 0, { axes: { [axis]: zero } })
  }
  for (const button of [13, 12, 10, 11, 8, 9]) await press(page, 0, button)
  await input(page, 0, { axes: { 0: 1 } })
  await input(page, 0, { axes: { 0: 0 } })
  await page.click('#pad-skip')
  await press(page, 0, 7)
  await expect(page.locator('.led')).toHaveClass(/online/)
  await input(page, 0, { axes: { 1: 1, 2: 1 } })
  await expect(page.locator('#pad-angle')).toHaveText('转向 左100%')
  await expect(page.locator('.rt output')).toHaveText('100%')
  await page.reload()
  await status(page, 'grid')
  await page.evaluate(() => window.connectPad(0, false))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  await press(page, 0, 13)
  await status(page, 'countdown')
})

test('gamepad-only menu navigation uses edges and supports separate player settings', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => window.connectPad(0))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  await press(page, 0, 8)
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'inputs')
  await expect(page.locator('#inputs-done')).toBeFocused()
  await press(page, 0, 12)
  await expect(page.locator('#pad-test')).toBeFocused()
  await press(page, 0, 12)
  await expect(page.locator('#adjust-vibration')).toBeFocused()
  await press(page, 0, 14)
  await expect(page.locator('#adjust-vibration')).toHaveValue('64')
  for (let i = 0; i < 4; i++) await press(page, 0, 12)
  await expect(page.locator('#adjust-stability')).toBeFocused()
  await press(page, 0, 15)
  await expect(page.locator('#adjust-stability')).toHaveValue('66')
  // Up to the driver tab and left to the adjacent driving mode.
  for (const key of [12, 14, 0]) await press(page, 0, key)
  await expect(page.locator('#drive-simulation')).toHaveAttribute('aria-pressed', 'true')
  await press(page, 0, 1)
  await expect(page.locator('dialog')).toBeHidden()
  await input(page, 0, { buttons: { 9: 1 } })
  await status(page, 'countdown')
  await input(page, 0, { buttons: { 9: 1 } })
  await expect(page.locator('dialog')).toBeHidden()
  await input(page, 0, { buttons: { 9: 0 } })
  await press(page, 0, 9)
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  await press(page, 0, 8)
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'inputs')
  await expect(page.locator('#adjust-stability')).toHaveValue('66')
  await expect(page.locator('#drive-simulation')).toHaveAttribute('aria-pressed', 'true')
  await press(page, 0, 1)
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  await press(page, 0, 0)
  await expect(page.locator('dialog')).toBeHidden()
})

test('a controller can save, reload and confirm a garage preset without a pointer in the dialog', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => window.connectPad(0))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  for (const action of ['save', 'load']) {
    await page.click('#garage-0')
    for (const key of [12, 15, 15, 15]) await press(page, 0, key)
    await expect(page.locator('#presets-tab')).toBeFocused()
    await press(page, 0, 0)
    await expect(page.locator(`[data-${action}-preset="0"]`)).toBeFocused()
    await press(page, 0, 0)
    await expect(page.locator('#preset-message')).toContainText(action === 'save' ? '已存入' : '已载入')
    await expect(page.locator('[data-load-preset="0"]')).toBeFocused()
    await press(page, 0, action === 'save' ? 1 : 9)
    await expect(page.locator('dialog')).toBeHidden()
  }
})

test('the D-pad can preview all three car schemes and toggle global livery from car selection', async ({
  page,
}) => {
  await load(page)
  await page.evaluate(() => window.connectPad(0))
  await page.click('#selection-home')
  await page.click('#track-next')
  await page.click('#car-paint')
  const scope = page.locator('#global-livery')
  await expect(page.locator('#paint')).toBeFocused()
  await press(page, 0, 13)
  for (const index of [0, 1, 2]) {
    if (index) await press(page, 0, 15)
    const tile = page.locator(`[data-scheme="${index}"]`)
    await expect(tile).toBeFocused()
    await press(page, 0, 0)
    await expect(tile).toHaveAttribute('aria-pressed', 'true')
  }
  await press(page, 0, 15)
  await expect(scope).toBeFocused()
  await press(page, 0, 0)
  await expect(scope).toBeChecked()
  await press(page, 0, 9)
  await expect(page.locator('#car-paint')).toHaveText('全局涂装')
})

test('the D-pad reaches the daily draft and B cancels without applying it', async ({ page }) => {
  await load(page)
  await page.evaluate(() => window.connectPad(0))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  const saved = await page.getAttribute('#setup', 'aria-label')
  await page.click('#setup')
  for (const key of [12, 12, 15, 15]) await press(page, 0, key)
  await expect(page.locator('#daily')).toBeFocused()
  await press(page, 0, 0)
  await expect(page.locator('#daily')).toHaveAttribute('data-filled', '')
  await press(page, 0, 1)
  await expect(page.locator('#dialog')).toBeHidden()
  await expect(page.locator('#setup')).toHaveAttribute('aria-label', saved ?? '')
})

test('the D-pad reaches every original layout across the desktop and phone grids', async ({ page }) => {
  await load(page)
  await page.evaluate(() => window.connectPad(0))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  const track = (index: number) => page.locator(`#layouts input[value="${index}"]`)
  async function choose(button: number, index: number) {
    await press(page, 0, button)
    await expect(track(index)).toBeFocused()
    await press(page, 0, 0)
    await expect(track(index)).toBeChecked()
  }
  await page.click('#setup')
  await expect(track(0)).toBeFocused()
  await choose(13, 8)
  await choose(15, 9)
  await choose(13, 11)
  await choose(12, 9)
  await choose(15, 10)
  await press(page, 0, 9)
  await expect(page.locator('#setup')).toContainText('镜湖山地赛道')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('#setup')
  await expect(track(10)).toBeFocused()
  await choose(13, 11)
  await choose(12, 9)
  await choose(15, 10)
  await choose(14, 9)
  await choose(12, 2)
  await choose(15, 8)
  await choose(12, 1)
  await choose(14, 0)
  await press(page, 0, 9)
  await expect(page.locator('#setup')).toContainText('云峰国际赛道')
})

test('a denied Gamepad API leaves keyboard, driving and setup available', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
    }),
  )
  await page.goto('/')
  await status(page, 'grid')
  await page.click('#inputs')
  await expect(page.locator('.input-note')).toContainText('浏览器未开放')
  await page.click('#source-keyboard')
  await page.click('#inputs-done')
  await page.keyboard.press('Space')
  await status(page, 'countdown')
  await page.keyboard.down('w')
  await expect(page.locator('#panel-0 .gas')).toHaveClass(/down/)
})

test('a fresh confirm press skips the finish watch without triggering the rematch', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 960, height: 540 })
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  const track = circuits[1]
  await load(page, `/#race/1/${encodeURIComponent(track.name)}/forward/clear/day/solo/1/5/easy`)
  await page.evaluate(() => window.connectPad(0))
  await page.clock.fastForward(100)
  await page.click('#apply-race')
  await page.click('#start')
  const race = makeRace(track, 1, { ...defaults, mode: 'solo', opponents: 5, difficulty: 'easy' })
  const lap = keyboardRace(page, race, 47)
  await lap.driveUntil(() => race.cars[0].finish !== null)
  await lap.release()
  await expect(page.locator('#skip-finish')).toBeVisible()
  await page.evaluate(() => window.changePad(0, { buttons: { 0: 1 } }))
  await page.clock.fastForward(100)
  await page.clock.fastForward(550)
  await status(page, 'finished')
  await expect(page.locator('.finish-status')).toContainText('提前结算')
  await expect(page.locator('.results small')).toHaveCount(5)
})

test('a pad U-turn keeps forward gears and race progress while glancing back', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 1) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
  await load(page)
  await page.evaluate(() => window.connectPad(0))
  await page.clock.fastForward(100)
  await page.click('#trial')
  await page.keyboard.press('Shift+c')
  await page.keyboard.press('Space')
  for (let i = 0; i < 12; i++) await page.clock.fastForward(250)
  await page.clock.fastForward(200)
  await status(page, 'racing')
  const panel = page.locator('#panel-0')
  await page.evaluate(() => window.changePad(0, { axes: { 0: 1 }, buttons: { 7: 0.33 } }))
  for (let i = 0; i < 18; i++) await page.clock.fastForward(200)
  // Finish the rotation manually before unwinding. Straightening the
  // wheels will no longer straighten a half-completed U-turn.
  await page.clock.fastForward(133)
  await expect(panel.locator('.feedback')).toHaveText('逆向行驶')
  await expect(panel.locator('.gear')).toHaveText('1')
  await page.evaluate(() =>
    window.changePad(0, { axes: { 0: 0, 2: -0.8, 3: 0.5 }, buttons: { 7: 0.8 } }),
  )
  for (let i = 0; i < 12; i++) await page.clock.fastForward(250)
  await page.evaluate(() => window.changePad(0, { axes: { 2: 0, 3: 0 }, buttons: { 11: 1 } }))
  await page.clock.fastForward(200)
  await expect(panel.locator('.turn')).toHaveText('后视')
  await expect(panel.locator('.feedback')).toHaveText('逆向行驶')
  await page.evaluate(() => window.changePad(0, { buttons: { 11: 0 } }))
  await page.clock.fastForward(250)
  await expect(panel.locator('.turn')).toBeHidden()
  expect(await speed(page, 0)).toBeGreaterThan(80)
  await expect(panel.locator('.gear')).toHaveText('2')
  await expect(panel.locator('.current')).toHaveText('1')
  await expect(panel).toHaveAttribute('data-view', 'chase')
})

test('rear view follows R3 even when keyboard steering takes over a held throttle', async ({ page }) => {
  await load(page)
  await page.click('#solo')
  await page.evaluate(() => window.connectPad(0))
  const panel = page.locator('#panel-0')
  await input(page, 0, { buttons: { 7: 1, 11: 1 } })
  await source(page, 0, 'pad')
  await expect(panel).toHaveAttribute('data-rear')
  await page.keyboard.down('a')
  await source(page, 0, 'keyboard')
  await expect(panel).toHaveAttribute('data-rear')
  await input(page, 0, { buttons: { 11: 0 } })
  await expect(panel).not.toHaveAttribute('data-rear')
  await input(page, 0, { buttons: { 11: 1 } })
  await expect(panel).toHaveAttribute('data-rear')
  await input(page, 0, { buttons: { 11: 0 } })
  await expect(panel).not.toHaveAttribute('data-rear')
  await source(page, 0, 'keyboard')
  await expect(panel.locator('.joystick')).toHaveAttribute('aria-valuenow', '-100')
  await page.keyboard.up('a')
})

test.describe('mixed devices', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })
  test('duel rear buttons stay clear of race positions and only affect the held seat', async ({
    page,
  }) => {
    await load(page)
    await page.locator('#start').tap()
    await status(page, 'racing')
    const panels = page.locator('.player')
    const views = () =>
      panels.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-view')))
    const original = await views()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      for (const id of [0, 1]) {
        const panel = panels.nth(id)
        const rear = page.locator(`#rear-${id}`)
        const rank = panel.locator('.position')
        await expect(rank).toBeVisible()
        await expect(rear).toBeInViewport({ ratio: 1 })
        const button = await rear.boundingBox()
        const position = await rank.boundingBox()
        if (!button || !position) throw new Error('Missing rear button or race position')
        expect(
          button.x + button.width <= position.x ||
            position.x + position.width <= button.x ||
            button.y + button.height <= position.y ||
            position.y + position.height <= button.y,
          `P${id + 1} at ${width} × ${height}`,
        ).toBe(true)
        // Use the same pointer path as the virtual pedals to inspect the hold mid-press.
        await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2)
        await page.mouse.down()
        await expect(panel).toHaveAttribute('data-rear')
        await expect(panels.nth(1 - id)).not.toHaveAttribute('data-rear')
        expect(await views()).toEqual(original)
        await page.mouse.up()
        await expect(page.locator('.player[data-rear]')).toHaveCount(0)
        expect(await views()).toEqual(original)
        await rear.tap()
        await expect(page.locator('.player[data-rear]')).toHaveCount(0)
        expect(await views()).toEqual(original)
      }
    }
  })

  test('keys and a tap reclaim a held pad, a neutral stick and an unplugged idle second pad do not', async ({
    page,
  }) => {
    await load(page)
    await page.locator('#solo').tap()
    await page.evaluate(() => {
      window.connectPad(0)
      window.connectPad(2)
    })
    const gas = await page.locator('.p1 .gas').boundingBox()
    assertBox(gas)
    await input(page, 0, { buttons: { 7: 0.94 } })
    await source(page, 0, 'pad')
    await expect(page.locator('.p1 .joystick')).toBeHidden()
    await page.keyboard.down('ArrowLeft')
    await source(page, 0, 'keyboard')
    await input(page, 0, { buttons: { 7: 0.85 } })
    await source(page, 0, 'keyboard')
    await page.keyboard.up('ArrowLeft')
    await input(page, 0, { buttons: { 7: 0 } })
    await input(page, 0, { axes: { 0: -0.83 } })
    await source(page, 0, 'pad')
    await page.touchscreen.tap(gas.x + gas.width / 2, gas.y + gas.height / 2)
    await source(page, 0, 'touch')
    await expect(page.locator('.p1 .joystick')).toBeVisible()
    await input(page, 0, { axes: { 0: 0 } })
    await page.locator('#start').tap()
    await page.evaluate(() => window.removePad(2))
    await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
    await expect(page.locator('dialog')).toBeHidden()
    await input(page, 0, { buttons: { 7: 0.83 } })
    await source(page, 0, 'pad')
    await expect(page.locator('.p1 .joystick')).toBeHidden()
    await page.touchscreen.tap(gas.x + gas.width / 2, gas.y + gas.height / 2)
    await source(page, 0, 'touch')
    await expect(page.locator('.p1 .joystick')).toBeVisible()
  })

  test('a touch player and a controller share landscape and portrait without stealing each other’s inputs', async ({
    page,
  }) => {
    await load(page)
    await page.evaluate(() => window.connectPad(0))
    await page.locator('#inputs').tap()
    await page.locator('#source-touch').tap()
    await page.locator('#seat-1').tap()
    await page.locator('#source-pad').tap()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [844, 390],
      [1194, 834],
    ]) {
      await page.setViewportSize({ width, height })
      await expect
        .poll(() =>
          page.locator('#dialog').evaluate((d) => {
            const inner = d.querySelector('.instrument') as HTMLElement
            return Math.max(d.scrollWidth - d.clientWidth, inner.scrollWidth - inner.clientWidth)
          }),
        )
        .toBeLessThanOrEqual(1)
      if (width >= 390)
        await expect
          .poll(() => page.locator('dialog').evaluate((d) => d.scrollHeight - d.clientHeight))
          .toBeLessThanOrEqual(1)
    }
    await page.locator('#inputs-done').tap()
    await source(page, 0, 'touch')
    await source(page, 1, 'pad')
    await expect(page.locator('.p2 .joystick')).toBeHidden()
    await page.locator('#start').tap()
    await input(page, 0, { buttons: { 7: 1 } })
    await page.keyboard.down('ArrowDown')
    await page.keyboard.down('w')
    await expect(page.locator('.keys .down')).toHaveCount(0)
    await status(page, 'racing')
    await expect.poll(() => speed(page, 1)).toBeGreaterThan(15)
    expect(await speed(page, 0)).toBe(0)
    const gas = await page.locator('.p1 .gas').boundingBox()
    assertBox(gas)
    await page.mouse.move(gas.x + gas.width / 2, gas.y + gas.height / 2)
    await page.mouse.down()
    await expect.poll(() => speed(page, 0)).toBeGreaterThan(6)
    await page.mouse.up()
    await source(page, 0, 'touch')
    await source(page, 1, 'pad')
  })
})
function assertBox(
  box: { x: number; y: number; width: number; height: number } | null,
): asserts box is NonNullable<typeof box> {
  if (!box) throw new Error('Missing pedal')
}

test('the D-pad enters a split cup and chooses a series without a pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await load(page)
  await page.evaluate(() => window.connectPad(0))
  await expect(page.locator('#inputs')).toHaveAttribute('data-count', '1')
  await press(page, 0, 12)
  await expect(page.locator('#setup')).toBeFocused()
  await press(page, 0, 14)
  await expect(page.locator('#cup')).toBeFocused()
  await press(page, 0, 0)
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'cup')
  await press(page, 0, 12)
  await expect(page.locator('#series-extreme')).toBeFocused()
  await press(page, 0, 14)
  await press(page, 0, 14)
  await press(page, 0, 0)
  await expect(page.locator('#series-alpine')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#series-alpine')).toBeFocused()
  await press(page, 0, 9)
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'duel')
  await expect(page.locator('#setup')).toContainText('星港滨海赛道')
  await expect(page.locator('#setup')).toContainText('第 1/3 站')
})
