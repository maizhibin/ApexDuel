import { expect, type Page, test } from '@playwright/test'

test.describe.configure({ timeout: 60_000 })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

const ready = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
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

test('overwriting and deleting each require confirmation and leave the other driver’s slot intact', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  for (const [id, vehicle] of [
    [0, 'amg'],
    [1, 'nova'],
  ] as const) {
    await open(page, id, vehicle)
    await page.click(save(1))
    await page.click(close)
  }
  await open(page, 0, 'formula')
  await page.click(save(1))
  await expect(page.locator(save(1))).toContainText('确认覆盖')
  await page.click(close)
  await open(page, 0)
  await page.click(load(1))
  await expect(model(page)).toHaveValue('amg')
  await page.click('[data-cmd=models]')
  await choose(page, 'vehicle', 'formula')
  await page.click(tab)
  await page.click(save(1))
  await page.click(save(1))
  await page.click(close)

  await open(page, 0)
  await page.click(load(1))
  await expect(model(page)).toHaveValue('formula')
  await page.click(remove(1))
  await expect(page.locator(remove(1))).toContainText('确认删除')
  await page.click(close)
  await open(page, 0)
  await page.click(remove(1))
  await page.click(remove(1))
  await page.click(close)
  await page.reload()
  await ready(page)
  await open(page, 0)
  await expect(page.locator(`${load(1)}:visible:enabled`)).toHaveCount(0)
  await page.click(close)
  await open(page, 1)
  await page.click(load(1))
  await expect(model(page)).toHaveValue('nova')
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
  await open(other, 0, 'nova')
  await other.click(save(0))
  await other.click(save(0))
  await expect(other.locator('#preset-message')).toContainText('已存入')
  await other.close()
  await page.click(remove(0))
  await expect(page.locator(remove(0))).toContainText('确认删除')
  await page.click(load(0))
  await expect(model(page)).toHaveValue('nova')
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
  await page.click(load(2))
  await page.click(apply)
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3/)
  await page.reload()
  await ready(page)
  await open(page, 0)
  await expect(page.locator(`${load(2)}:visible:enabled`)).toHaveCount(0)
})

test.describe('touch garage', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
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
