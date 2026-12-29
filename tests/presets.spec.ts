import { expect, type Page, test } from '@playwright/test'
import { openGrid, openTracks } from './navigation.ts'

test.describe.configure({ timeout: 60_000 })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

const ready = (page: Page) => openGrid(page)
const choose = (page: Page, name: string, value: string) =>
  page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()
const model = (page: Page) => page.locator('input[name=vehicle]:checked')
const apply = '#garage-options .action'
const close = '#dialog .close'
const tab = '#presets-tab'
const save = (slot: number) => `[data-save-preset="${slot}"]`
const load = (slot: number) => `[data-load-preset="${slot}"]`
const remove = (slot: number) => `[data-remove-preset="${slot}"]`

async function open(page: Page, id: number, vehicle?: string) {
  await page.click(`#garage-${id}`)
  if (vehicle) await choose(page, 'vehicle', vehicle)
  await page.click(tab)
  await expect(page.locator('#presets')).toBeVisible()
}

test('only the active garage panel takes up space, including after visiting presets', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  await page.click('#garage-0')
  const panels = ['models', 'appearance', 'tuning', 'presets']
  for (const name of ['models', 'presets', 'appearance', 'tuning', 'models']) {
    await page.click(`[data-cmd="${name}"]`)
    await expect(page.locator(`#${name}`)).toBeVisible()
    for (const other of panels.filter((id) => id !== name))
      await expect(page.locator(`#${other}`)).toBeHidden()
  }
})

test('saving the full draft survives cancellation and reload but only confirmation changes the grid', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  const original = await page.locator('#garage-0').getAttribute('aria-label')
  await page.click('#garage-0')
  await choose(page, 'vehicle', 'amg')
  await page.click('#paint')
  await choose(page, 'pattern', '4')
  await page.click('[data-edit=primaryColor]')
  await page.fill('#paint-code', '#A540EC')
  await page.keyboard.press('Enter')
  await page.click('#number-code')
  await page.fill('#number-code', '61')
  await page.keyboard.press('Enter')
  await page.click('#tune')
  await choose(page, 'tyre', 'sport')
  await choose(page, 'lamps', 'on')
  await page.getByRole('switch', { name: '手动换挡' }).click()
  await page.click(tab)
  await page.click(save(0))
  await page.click(close)
  await page.reload()
  await ready(page)
  await expect(page.locator('#garage-0')).toHaveAccessibleName(original ?? '')

  await open(page, 0)
  await expect(page.locator('[data-load-preset]')).toHaveCount(0)
  await page.click(close)
  await open(page, 0, 'amg')
  await page.click(load(0))
  await expect(page.locator('#presets')).toBeVisible()
  await expect(model(page)).toHaveValue('amg')
  await page.click('#paint')
  await expect(page.locator('input[name=pattern]:checked')).toHaveValue('4')
  await page.click('[data-edit=primaryColor]')
  await expect(page.locator('#paint-code')).toHaveValue('#A540EC')
  await expect(page.locator('#number-code')).toHaveValue('61')
  await page.click('#tune')
  await expect(page.getByRole('switch', { name: '手动换挡' })).toBeChecked()
  await expect(page.locator('input[name=lamps]:checked')).toHaveValue('on')
  await choose(page, 'lamps', 'off')
  await page.click(apply)
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3.*加速纹路胎.*#61/)
  const grid = await page.evaluate(() => JSON.parse(localStorage['apex.garage.v1']))
  expect(grid.setup[0]).toMatchObject({
    primaryColor: '#a540ec',
    raceNumber: 61,
    pattern: 4,
    tyre: 'sport',
    manual: true,
    lamps: 'off',
  })
  await open(page, 0)
  await page.click(load(0))
  await page.click('#tune')
  await expect(page.locator('input[name=lamps]:checked')).toHaveValue('on')
  await page.click(close)
  await expect(page.locator('.p1 .light-toggle')).toHaveAttribute('aria-pressed', 'false')
})

test('the same slot on two cars and two drivers stays independent through overwrite and delete', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  for (const [id, vehicle] of [
    [0, 'amg'],
    [1, 'amg'],
    [0, 'formula'],
  ] as const) {
    await open(page, id, vehicle)
    await expect(page.locator(load(1))).toHaveCount(0)
    await page.click(save(1))
    await expect(page.locator(load(1))).toBeVisible()
    await page.click(close)
  }
  await open(page, 0, 'formula')
  await page.click(save(1))
  await expect(page.locator(save(1))).toContainText('确认覆盖')
  await page.click(close)
  await open(page, 0, 'formula')
  await page.click(load(1))
  await page.click('#paint')
  await choose(page, 'paint', '9')
  await page.click(tab)
  await page.click(save(1))
  await expect(page.locator(save(1))).toContainText('确认覆盖')
  await page.click(save(1))
  await page.click(close)

  await open(page, 0, 'formula')
  await expect(page.locator(load(1))).toContainText('玫瑰粉')
  await page.click(remove(1))
  await expect(page.locator(remove(1))).toContainText('确认删除')
  await page.click(close)
  await open(page, 0, 'formula')
  await page.click(remove(1))
  await page.click(remove(1))
  await page.click(close)
  await page.reload()
  await ready(page)
  await open(page, 0, 'formula')
  await expect(page.locator(load(1))).toHaveCount(0)
  await page.click(close)
  for (const id of [0, 1]) {
    await open(page, id, 'amg')
    await page.click(load(1))
    await expect(model(page)).toHaveValue('amg')
    await page.click('#paint')
    await expect(page.locator('#paint-name')).toHaveText(id ? '孔雀青' : '钛空银')
    await page.click(close)
  }
})

test('a preset replaced in another tab needs a fresh delete confirmation', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await open(page, 0, 'amg')
  await page.click(save(0))
  await page.click(remove(0))
  await expect(page.locator(remove(0))).toContainText('确认删除')
  const other = await page.context().newPage()
  await other.goto('/')
  await ready(other)
  await open(other, 0, 'amg')
  await other.click('#paint')
  await choose(other, 'paint', '10')
  await other.click(tab)
  await other.click(save(0))
  await other.click(save(0))
  await expect(other.locator('#preset-message')).toContainText('已存入')
  await other.close()
  await page.click(remove(0))
  await expect(page.locator(remove(0))).toContainText('确认删除')
  await page.click(load(0))
  await expect(model(page)).toHaveValue('amg')
  await page.click('#paint')
  await expect(page.locator('#paint-name')).toHaveText('英伦绿')
})

test('blocked storage reports a session-only preset and still lets the driver apply it', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError')
      },
    }),
  )
  await page.goto('/')
  await ready(page)
  await open(page, 0, 'amg')
  await page.click(save(2))
  await expect(page.locator('#presets [role=status]')).toContainText('仅本页')
  await page.click(close)
  await open(page, 0)
  await expect(page.locator(load(2))).toHaveCount(0)
  await page.click(close)
  await open(page, 0, 'amg')
  await page.click(load(2))
  await page.click(apply)
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3/)
  await page.reload()
  await ready(page)
  await open(page, 0, 'amg')
  await expect(page.locator(`${load(2)}:visible:enabled`)).toHaveCount(0)
})

test('changing cars from the selection page restores local colors and global mode is reversible per driver', async ({
  page,
}) => {
  await page.goto('/')
  await openTracks(page)
  await page.click('#track-next')
  const scope = page.getByRole('switch', { name: '全局涂装' })
  const car = (name: string) => page.click(`[data-car="${name}"]`)
  const look = async (color: string, pattern: number, number: string) => {
    await expect(page.locator('#paint-name')).toHaveText(color)
    await expect(page.locator('input[name=pattern]:checked')).toHaveValue(String(pattern))
    await expect(page.locator('#number-preview')).toHaveText(number)
  }
  await page.click('#car-paint')
  await expect(scope).not.toBeChecked()
  await choose(page, 'paint', '9')
  await choose(page, 'pattern', '4')
  await page.click('[data-edit=raceNumber]')
  await page.fill('#number-code', '68')
  await page.click(apply)
  await car('amg')
  const m4Tile = page.locator('[data-car=m4]')
  await expect(m4Tile).toHaveAccessibleDescription(/玫瑰粉.*闪电.*#68/)
  await expect(m4Tile.locator('img')).toHaveAttribute('src', /^blob:/)
  await expect(page.locator('[data-car] canvas')).toHaveCount(1)
  await page.click('#car-paint')
  await look('钛空银', 2, '01')
  await page.click('[data-scheme="1"]')
  await look('孔雀青', 1, '01')
  await page.click(apply)
  await page.reload()
  await openTracks(page)
  await page.click('#track-next')
  await car('m4')
  await page.click('#car-paint')
  await look('玫瑰粉', 4, '68')
  await scope.click()
  await page.click(close)
  await expect(page.locator('#car-paint')).toHaveText('涂装')
  await page.click('#car-paint')
  await expect(scope).not.toBeChecked()
  await scope.click()
  await page.click(apply)
  await car('amg')
  await expect(page.locator('#car-paint')).toHaveText('全局涂装')
  await expect(page.locator('[data-car=huracan]')).toHaveAccessibleDescription(/玫瑰粉.*闪电.*#68/)
  await page.click('#car-paint')
  await look('玫瑰粉', 4, '68')
  await expect(scope).toBeChecked()
  await page.click('[data-scheme="2"]')
  await look('曜石黑', 4, '68')
  await page.click(apply)
  await page.reload()
  await openTracks(page)
  await page.click('#track-next')
  await page.click('#driver-choice [data-driver="1"]')
  await expect(page.locator('[data-car=amg]')).toHaveAccessibleDescription(/孔雀青.*双纵带.*#02/)
  await expect(page.locator('[data-car=amg] img')).not.toHaveAttribute('src', /^blob:/)
  await car('amg')
  await page.click('#car-paint')
  await expect(scope).not.toBeChecked()
  await look('孔雀青', 1, '02')
  await page.click(close)
  await page.click('#driver-choice [data-driver="0"]')
  await car('m4')
  await page.click('#car-paint')
  await look('曜石黑', 4, '68')
  await scope.click()
  await look('玫瑰粉', 4, '68')
  await page.click(apply)
  await car('amg')
  await page.click('#grid-preview')
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3.*孔雀青.*双纵带.*#01/)
  await expect(page.locator('#garage-1')).toHaveAccessibleName(/Mercedes-AMG GT3.*孔雀青.*双纵带.*#02/)
  await page.click('#garage-0')
  await choose(page, 'vehicle', 'm4')
  await page.click('#paint')
  await look('玫瑰粉', 4, '68')
})

test('livery shortcuts use model presets without applying mechanical changes and keep the mixer in sync', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  await page.click('#garage-0')
  await page.click('#paint')
  await expect(page.locator('[data-scheme]')).toHaveCount(3)
  await expect(page.locator('[data-scheme="0"]')).toHaveAttribute('aria-pressed', 'true')
  await page.click('[data-edit=primaryColor]')
  await page.fill('#paint-code', '#AE442D')
  await page.fill('#number-code', '79')
  await page.click('#tune')
  await choose(page, 'tyre', 'wet')
  await page.getByRole('switch', { name: '手动换挡' }).click()
  await page.click(tab)
  await page.click(save(1))
  await page.click(close)
  await page.click('#garage-0')
  await page.click('#paint')
  const saved = page.locator('[data-scheme="1"]')
  await expect(saved).toHaveAccessibleName(/已存方案 02.*自定义.*#79/)
  await page.click('[data-edit=primaryColor]')
  await saved.click()
  await expect(saved).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#paint-code')).toHaveValue('#AE442D')
  await expect(page.locator('#number-code')).toHaveValue('79')
  await page.click('[data-scheme="2"]')
  await expect(page.locator('#paint-code')).toHaveValue('#E8EBF1')
  await expect(page.locator('#number-code')).toHaveValue('79')
  await saved.click()
  await page.click('#tune')
  await expect(page.locator('input[name=tyre]:checked')).toHaveValue('auto')
  await expect(page.getByRole('switch', { name: '手动换挡' })).not.toBeChecked()
  await page.click(tab)
  await page.click(load(1))
  await page.click('#tune')
  await expect(page.locator('input[name=tyre]:checked')).toHaveValue('wet')
  await expect(page.getByRole('switch', { name: '手动换挡' })).toBeChecked()
  await page.click('[data-cmd=models]')
  await choose(page, 'vehicle', 'amg')
  await page.click('#paint')
  await expect(saved).toHaveAccessibleName(/原厂配色 02.*孔雀青/)
  await expect(page.locator('#paint-code')).toHaveValue('#949CA9')
  await expect(page.locator('#number-code')).toHaveValue('01')
  await page.click('[data-cmd=models]')
  await choose(page, 'vehicle', 'm4')
  await page.click('#paint')
  await expect(page.locator('#paint-code')).toHaveValue('#AE442D')
  await page.click(tab)
  await page.click(remove(1))
  await page.click(remove(1))
  await page.click('#paint')
  await expect(saved).toHaveAccessibleName(/原厂配色 02.*极光蓝/)
})

test('two slots with matching liveries and different tunes highlight only the chosen swatch', async ({
  page,
}) => {
  await page.goto('/')
  await openTracks(page)
  await page.click('#track-next')
  await page.click('#car-paint')
  await page.click(tab)
  await page.click(save(0))
  await page.click('#tune')
  await choose(page, 'tyre', 'wet')
  await page.click(tab)
  await page.click(save(1))
  await page.click('#paint')
  const chosen = page.locator('[data-scheme][aria-pressed="true"]')
  await expect(chosen).toHaveCount(1)
  await page.click('[data-scheme="1"]')
  await expect(chosen).toHaveAttribute('data-scheme', '1')
  await page.click('[data-scheme="0"]')
  await expect(chosen).toHaveAttribute('data-scheme', '0')
  await page.click('#tune')
  await expect(page.locator('input[name=tyre]:checked')).toHaveValue('wet')
})

test.describe('touch garage', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('the three schemes and global switch stay tappable on wide and narrow phones in English', async ({
    page,
  }) => {
    await page.goto('/?lang=en')
    await openTracks(page)
    await page.tap('#track-next')
    await page.tap('#car-paint')
    const toggle = page.getByRole('switch', { name: 'Global livery' })
    await expect(toggle).toBeVisible()
    const offset = () => page.locator('.exhibition').evaluate((el) => [el.scrollLeft, el.scrollTop])
    for (const [width, height] of [
      [320, 480],
      [390, 844],
      [568, 260],
      [568, 284],
      [568, 320],
      [667, 375],
      [844, 390],
      [874, 292],
      [768, 1024],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height })
      const outside = await page.locator('#dialog').evaluate((node) => {
        const frame = node.getBoundingClientRect()
        const studio = node.querySelector('.exhibition')?.getBoundingClientRect()
        return [...node.querySelectorAll('.schemes button, .livery-scope, #global-livery, .action')]
          .filter((el) => {
            const box = el.getBoundingClientRect()
            const limit = el.matches('.action') ? frame : studio
            return (
              !limit ||
              !box.height ||
              !box.width ||
              box.x < limit.x - 1 ||
              box.y < limit.y - 1 ||
              box.right > limit.right + 1 ||
              box.bottom > limit.bottom + 1 ||
              el.scrollWidth > el.clientWidth + 1
            )
          })
          .map((el) => el.className || el.id || el.textContent)
      })
      expect(outside, `${width}×${height}`).toEqual([])
      await toggle.tap()
      expect(await offset(), `preview after toggle at ${width}×${height}`).toEqual([0, 0])
      await page.tap('[data-scheme="2"]')
      expect(await offset(), `preview after scheme at ${width}×${height}`).toEqual([0, 0])
      await expect(page.locator('#studio canvas')).toBeInViewport({ ratio: 0.98 })
      await expect(page.locator('[data-scheme="2"]')).toHaveAttribute('aria-pressed', 'true')
    }
    await toggle.tap()
    await page.tap(apply)
    await expect(page.locator('#car-paint')).toHaveText('Global livery')
    await page.tap('[data-car=amg]')
    await page.tap('#car-paint')
    await expect(toggle).toBeChecked()
    await expect(page.locator('input[name=paint]:checked')).toHaveValue('2')
  })
  test('all preset slots stay reachable after narrow portrait and landscape rotations', async ({
    page,
  }) => {
    await page.goto('/')
    await ready(page)
    await page.tap('#garage-0')
    await page.tap('label:has(input[name=vehicle][value=amg])')
    await page.tap(tab)
    await expect(page.locator('#presets [data-save-preset]')).toHaveCount(3)
    await page.tap(save(2))
    await page.tap(close)
    await page.tap('#garage-0')
    await page.tap('label:has(input[name=vehicle][value=amg])')
    await page.tap(tab)
    for (const [width, height] of [
      [320, 480],
      [375, 667],
      [414, 736],
      [568, 260],
      [568, 320],
      [874, 292],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      const overflow = await page
        .locator('dialog')
        .evaluate((node) => [node.scrollWidth - node.clientWidth, node.scrollHeight - node.clientHeight])
      expect(overflow, `garage at ${width}×${height}`).toEqual([0, 0])
      for (const target of [tab, save(0), save(1), save(2), load(2), remove(2), apply]) {
        const button = page.locator(target)
        await button.tap({ trial: true, timeout: 5000 })
        const visible = await button.evaluate((node) => {
          const box = node.getBoundingClientRect()
          const frame = node.closest('dialog')?.getBoundingClientRect()
          return frame && box.left >= frame.left - 1 && box.right <= frame.right + 1
        })
        expect(visible, `${target} at ${width}×${height}`).toBe(true)
      }
    }
    await page.tap(load(2))
    await page.tap(apply)
    await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3/)
  })
})
