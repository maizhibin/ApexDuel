import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'

test.use({ locale: 'en-US' })
const ready = async (page: Page, language = 'en') => {
  await expect(page.locator('body')).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
  await expect(page.locator('html')).toHaveAttribute('lang', language)
}

async function englishUI(page: Page) {
  const untranslated = await page.evaluate(
    (visibleText) => {
      const text = [document.title, visibleText.replace('中文', '')]
      for (const element of document.querySelectorAll('[title], [aria-label], [placeholder], [alt]')) {
        if (element.id === 'language' || !element.getClientRects().length) continue
        for (const key of ['title', 'aria-label', 'placeholder', 'alt']) {
          text.push(element.getAttribute(key) ?? '')
        }
      }
      return text.flatMap((line) => line.split('\n')).filter((line) => /\p{Script=Han}/u.test(line))
    },
    await page.locator('body').innerText(),
  )
  expect(untranslated).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
})

test('the grid switches languages without rewriting saved circuits, cars or race conditions', async ({
  page,
}) => {
  test.setTimeout(75000)
  await page.goto('/')
  await ready(page)
  await expect(page.locator('#setup')).toHaveAccessibleName(/Yunfeng International/)
  await expect(page.locator('#language')).toHaveText('中文')
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', /manifest-en.webmanifest$/)
  await englishUI(page)
  await page.click('#solo')
  await page.click('#garage-0')
  await page.locator('label:has(input[name=vehicle][value=amg])').click()
  await page.click('#garage-options .action')
  await page.click('#setup')
  await page.click('[data-cmd=ring]')
  for (const [name, value] of Object.entries({
    direction: 'reverse',
    laps: 5,
    opponents: 5,
    weather: 'rain',
    time: 'night',
  })) {
    await page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()
  }
  await englishUI(page)
  await page.click('#options .action')
  const track = page.locator('#setup')
  const setup = /Nürburgring Nordschleife, Reverse, 5 laps, 5 AI, Rain · Night/
  await expect(track).toHaveAccessibleName(setup)
  const garage = () => page.evaluate(() => localStorage.getItem('apex.garage.v1'))
  const original = await garage()
  expect(original).toContain('纽博格林北环')
  await page.click('#language')
  await ready(page, 'zh-CN')
  await expect(track).toHaveAccessibleName(/纽博格林北环，反向，5 圈，5 名 AI，雨天 · 夜晚/)
  await expect(page.locator('#garage-0')).toHaveAccessibleName(/Mercedes-AMG GT3/)
  await page.goto('/')
  await ready(page, 'zh-CN')
  await page.click('#language')
  await ready(page)
  await page.reload()
  await ready(page)
  await expect(track).toHaveAccessibleName(setup)
  expect(await garage()).toEqual(original)
})

test('English menus, accessibility labels, racing HUD and daily links', async ({ page }) => {
  test.setTimeout(60000)
  await page.goto('/?lang=en#today/trial')
  await ready(page)
  await expect(page.locator('#apply-race')).toBeVisible()
  await englishUI(page)
  await page.click('#apply-race')
  await expect(page.locator('#trial')).toHaveAttribute('aria-pressed', 'true')
  await englishUI(page)
  await page.click('#garage-0')
  for (const tab of ['#paint', '#tune', '#presets-tab']) {
    await page.click(tab)
    await englishUI(page)
  }
  await page.keyboard.press('Escape')
  for (const control of ['#help', '#inputs', '#cup', '#setup']) {
    await page.click(control)
    await expect(page.locator('#dialog')).toBeVisible()
    await englishUI(page)
    await page.keyboard.press('Escape')
  }
  await page.click('#start')
  await expect(page.locator('#language')).toBeHidden()
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 15000 })
  await page.click('#pause')
  await expect(page.locator('#dialog')).toBeVisible()
  await englishUI(page)
})

test('portable game honors an explicit language without persistent storage', async ({ page }) => {
  test.setTimeout(50000)
  const offline = pathToFileURL(resolve('dist/APEX-DUEL.html')).href
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('No storage')
      },
    }),
  )
  await page.goto(`${offline}?lang=zh-CN`)
  await ready(page, 'zh-CN')
  await page.click('#language')
  await ready(page)
  await expect(page.locator('#start')).toHaveAccessibleName('Start Race')
  await englishUI(page)
})

test('a narrow screen leaves language, setup and race controls individually tappable', async ({
  page,
}) => {
  await page.goto('/?lang=en')
  await ready(page)
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [390, 844],
    [540, 720],
    [568, 320],
    [667, 375],
    [844, 390],
    [1024, 768],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const blocked = await page.evaluate(() => {
      const ids = [
        'solo',
        'duel',
        'trial',
        'cup',
        'setup',
        'language',
        'guide',
        'inputs',
        'help',
        'start',
      ]
      return ids.filter((id) => {
        const button = document.getElementById(id)
        if (!button) return true
        const r = button.getBoundingClientRect()
        return (
          r.width < (id === 'setup' ? 72 : 23) ||
          !button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
      })
    })
    expect(blocked, `${width} × ${height}`).toEqual([])
  }
})
