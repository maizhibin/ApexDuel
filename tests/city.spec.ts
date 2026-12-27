import { expect, type Page, test } from '@playwright/test'

const ready = async (page: Page) => {
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 20000 })
}
const choose = async (page: Page, name: string, value: string) => {
  await page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()
}
const start = async (page: Page) => {
  await page.click('#start')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 20000 })
}
async function dialogFits(page: Page) {
  const result = await page.locator('dialog').evaluate((d) => ({
    horizontal: d.scrollWidth - d.clientWidth,
    vertical: d.scrollHeight - d.clientHeight,
  }))
  expect(result.horizontal).toBeLessThanOrEqual(1)
  expect(result.vertical).toBeLessThanOrEqual(1)
}

test.beforeEach(async ({ page }) => {
  test.setTimeout(85000)
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

test('Hangzhou link leaves the saved grid intact, jump and rejoin in solo free drive', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?lang=en#city/hangzhou')
  await ready(page)
  await expect(page.locator('body')).toHaveAttribute('data-tour', '')
  await expect(page.locator('#setup')).toHaveAccessibleName(/Hangzhou · West Lake.*Free drive/)
  await expect(page.locator('#ai-settings')).toContainText('Normal')
  await expect(page.locator('#solo')).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => localStorage.getItem('apex.garage.v1'))).toBeNull()
  await start(page)
  await expect(page.locator('#panel-0 .position')).toContainText('Beishan')
  await page.keyboard.press('b')
  await expect(page.locator('[data-cmd=go-stop]')).toBeDisabled()
  await expect(page.locator('.atlas-map [data-stop]')).toHaveCount(6)
  await page.click('[data-cmd=map-zoom]')
  await expect(page.locator('.street-detail')).toContainText('P1')
  await page.click('.atlas-stops [data-stop="1"]')
  await expect(page.locator('.street-detail')).toContainText(/Yan.an Road/)
  await expect(page.locator('.street-detail')).not.toContainText(/\p{Script=Han}/u)
  await expect(page.locator('.atlas-map [data-stop="1"]')).toBeHidden()
  await page.click('[data-cmd=map-zoom]')
  await expect(page.locator('.atlas-map [data-stop="1"]')).toHaveAttribute('aria-pressed', 'true')
  await page.click('[data-cmd=open-photo]')
  await expect(page.locator('.atlas-caption a')).toHaveAttribute('href', /20700881/)
  await page.click('[data-cmd=next-photo]')
  await expect(page.locator('.atlas-caption a')).toHaveAttribute('href', /20700876/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.atlas-map')).toBeVisible()
  await expect(page.locator('.atlas-photo')).toHaveAttribute('data-image', '1')
  await page.click('.atlas-stops [data-stop="3"]')
  await expect(page.locator('.atlas-map [data-stop="3"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('dialog')).not.toContainText(/\p{Script=Han}/u)
  await page.click('[data-cmd=go-stop]')
  await expect(page.locator('#panel-0 .position')).toContainText('Nanshan')
  await expect(page.locator('#panel-0 .feedback')).toContainText('Accelerate')
  await page.keyboard.down('w')
  try {
    await expect(page.locator('#panel-0 .current')).not.toHaveText('0.00', { timeout: 14000 })
  } finally {
    await page.keyboard.up('w')
  }
  await page.keyboard.press('r')
  await expect(page.locator('#panel-0 .feedback')).not.toContainText('Accelerate')
  await expect(page.locator('#panel-0 .current')).not.toHaveText('0.00')
  await page.click('#pause')
  await page.click('[data-cmd=atlas]')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveAttribute('data-mode', 'pause')
  await page.click('[data-cmd=return-road]')
  await expect(page.locator('dialog')).toBeHidden()
  await page.reload()
  await ready(page)
  await expect(page.locator('#setup')).toContainText('Yunfeng')
  expect(errors).toEqual([])
})

test('selecting the lake saves weather, direction, race and free-drive options without changing other tracks', async ({
  page,
}) => {
  await page.goto('/')
  await ready(page)
  await page.click('#city-go')
  await expect(page.locator('.tour-tip')).toBeVisible()
  await expect(page.locator('.race-fields input[name=laps]').first().locator('..')).toBeHidden()
  await choose(page, 'traffic', 'heavy')
  await choose(page, 'weather', 'rain')
  await choose(page, 'time', 'night')
  await choose(page, 'direction', 'reverse')
  await page.click('#options .action')
  await ready(page)
  await page.reload()
  await ready(page)
  await expect(page.locator('#setup')).toHaveAccessibleName(/杭州西湖环线.*反向.*自由巡游.*雨.*夜/)
  await expect(page.locator('#setup')).toHaveAttribute('data-direction', 'reverse')
  await page.click('#setup')
  await expect(page.locator('[name=traffic][value=heavy]')).toBeChecked()
  await choose(page, 'city-mode', 'race')
  await choose(page, 'traffic', 'light')
  await choose(page, 'opponents', '2')
  await choose(page, 'laps', '1')
  await page.click('#options .action')
  await page.reload()
  await ready(page)
  await expect(page.locator('body')).not.toHaveAttribute('data-tour', '')
  await expect(page.locator('#setup')).toHaveAccessibleName(/杭州西湖环线.*1 圈.*2 名 AI/)
  await page.click('#setup')
  await expect(page.locator('[name=city-mode][value=race]')).toBeChecked()
  await expect(page.locator('[name=traffic][value=light]')).toBeChecked()
  await page.click('button[data-cmd=original]')
  await expect(page.locator('.city-options')).toBeHidden()
  await page.click('#options .action')
  await expect(page.locator('body')).not.toHaveAttribute('data-city', '')
  await expect(page.locator('#city-go')).toBeVisible()
})

test('touch drivers can visit different streets using the portrait and landscape maps', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    hasTouch: true,
    viewport: { width: 844, height: 390 },
    locale: 'zh-CN',
  })
  try {
    await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
    await page.goto('/')
    await ready(page)
    await page.tap('#city-go')
    await page.tap('#options .action')
    await start(page)
    await page.tap('#open-atlas')
    await dialogFits(page)
    await page.tap('.atlas-drivers [data-driver="1"]')
    await page.tap('.atlas-map [data-stop="3"]')
    await page.tap('[data-cmd=go-stop]')
    await expect(page.locator('#panel-1 .position')).toContainText('南山路')
    await expect(page.locator('#panel-0 .position')).toContainText('北山街')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.tap('#open-atlas')
    await dialogFits(page)
    await page.tap('[data-cmd=map-zoom]')
    await page.tap('.atlas-drivers [data-driver="1"]')
    await expect(page.locator('.street-detail')).toContainText('P2')
    await expect(page.locator('.street-detail')).not.toContainText('P1')
    await page.tap('.atlas-drivers [data-driver="0"]')
    await expect(page.locator('.street-detail')).toContainText('P1')
    await page.tap('.atlas-stops [data-stop="1"]')
    await expect(page.locator('.street-detail')).toContainText('延安路')
    await dialogFits(page)
    await page.tap('[data-cmd=go-stop]')
    await expect(page.locator('#panel-0 .position')).toContainText('延安路')
    await expect(page.locator('#panel-1 .position')).toContainText('南山路')
    await expect(page.locator('#map .circuit circle')).toHaveCount(2)
  } finally {
    await page.close()
  }
})

test('a daily city race replaces the free-drive draft without persisting before confirmation', async ({
  page,
}) => {
  await page.clock.setFixedTime(Date.parse('2027-01-02T00:00:00+08:00'))
  await page.goto('/')
  await ready(page)
  await page.click('#city-go')
  await choose(page, 'traffic', 'heavy')
  await page.click('#daily')
  await expect(page.locator('#layouts')).toHaveAttribute('data-group', 'city')
  await expect(page.locator('[name=city-mode][value=race]')).toBeChecked()
  await expect(page.locator('[name=traffic][value=normal]')).toBeChecked()
  await expect(page.locator('[name=laps][value="1"]')).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('apex.garage.v1'))).toBeNull()
  await page.click('#options .action')
  await expect(page.locator('body')).not.toHaveAttribute('data-tour', '')
  await expect(page.locator('#setup')).toContainText('杭州西湖环线')
})

test('the city shortcut fits between the keyboard diagrams on a narrow window', async ({ page }) => {
  await page.goto('/?lang=en')
  await ready(page)
  for (const mode of ['duel', 'solo']) {
    if (mode === 'solo') await page.click('#solo')
    for (const width of [320, 390, 480]) {
      await page.setViewportSize({ width, height: 667 })
      const overlaps = await page.locator('#city-go').evaluate((el) => {
        const a = el.getBoundingClientRect()
        return [...document.querySelectorAll('.player .key, .speedo, #start')].flatMap((part) => {
          const b = part.getBoundingClientRect()
          if (a.left >= b.right || a.top >= b.bottom || a.right <= b.left || a.bottom <= b.top) return []
          return [part.className]
        })
      })
      expect(overlaps, `${mode} ${width} px`).toEqual([])
    }
  }
  await page.click('#city-go')
  await expect(page.locator('#layouts .destination')).toBeVisible()
})

test('a guest visit survives a language change without replacing the saved circuit', async ({
  page,
}) => {
  await page.goto('/?lang=zh-CN#city/hangzhou')
  await ready(page)
  await page.click('#language')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await ready(page)
  await expect(page.locator('#setup')).toContainText('West Lake')
  await expect(page.locator('body')).toHaveAttribute('data-tour', '')
  await page.click('#duel')
  await page.click('#language')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await ready(page)
  await expect(page.locator('body')).toHaveAttribute('data-tour', '')
  await expect(page.locator('#duel')).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await ready(page)
  await expect(page.locator('body')).not.toHaveAttribute('data-city', '')
})

test('returning from a city time trial keeps the active race selected in setup', async ({ page }) => {
  await page.goto('/?lang=en')
  await ready(page)
  await page.click('#trial')
  await page.click('#city-go')
  await page.click('#options .action')
  await page.click('#ai-settings')
  await expect(page.locator('.timing-card .osm-credit')).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/copyright',
  )
  await page.keyboard.press('Escape')
  await page.click('#solo')
  await expect(page.locator('body')).not.toHaveAttribute('data-tour', '')
  await page.click('#setup')
  await expect(page.locator('[name=city-mode][value=race]')).toBeChecked()
  await page.click('#options .action')
  await expect(page.locator('body')).not.toHaveAttribute('data-tour', '')
  await page.reload()
  await ready(page)
  await expect(page.locator('#setup')).toContainText('West Lake')
  await expect(page.locator('body')).not.toHaveAttribute('data-tour', '')
})
