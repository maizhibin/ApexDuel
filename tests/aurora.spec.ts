import { expect, type Page, test } from '@playwright/test'

// Measure the colour of the sky above the starting lights. Do not depend on
// a fixed pixel, a particular antialiasing mode or the position of a star.
async function greenSky(page: Page) {
  const frame = await page.locator('#track').screenshot()
  return page.evaluate(
    async (png) => {
      const image = new Image()
      image.src = png
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 160
      canvas.height = 90
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Cannot inspect the starting grid')
      ctx.drawImage(image, 0, 0, 160, 90)
      const { data } = ctx.getImageData(56, 0, 48, 20)
      let count = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 1] > data[i] + 38 && data[i + 1] > data[i + 2] + 4) count++
      }
      return count
    },
    `data:image/png;base64,${frame.toString('base64')}`,
  )
}

test('aurora is local to the new circuit, reverse night trials survive reload', async ({ page }) => {
  test.setTimeout(60000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGL/i.test(m.text())) errors.push(m.text())
  })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    localStorage.setItem('apex.view.0', 'chase')
  })
  await page.goto('/')
  const body = page.locator('body')
  await expect(body).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
  await page.click('#trial')
  const setup = page.locator('#setup')
  const choose = async (index: number, reverse = false) => {
    await setup.click()
    const card = page.locator(`#layouts label:has(input[value="${index}"])`)
    if (index === 11) await expect(card).toContainText('推荐夜晚')
    await card.click()
    if (reverse) await page.locator('.direction').getByText('反向').click()
    await page.locator('#time-field').getByText('夜晚').click()
    await page.click('#options .action')
  }
  await choose(11)
  const aurora = await greenSky(page)
  await choose(0)
  expect(aurora).toBeGreaterThan((await greenSky(page)) + 16)
  await choose(11, true)
  await page.reload()
  await expect(body).toHaveAttribute('data-status', 'grid', { timeout: 15000 })
  await expect(setup).toHaveAccessibleName(/极光冰湾赛道，反向.*夜晚/)
  await expect(page.locator('#trial')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#start')
  await page.keyboard.down('w')
  await expect(body).toHaveAttribute('data-status', 'racing', { timeout: 15000 })
  await expect(page.locator('.speed').first()).not.toHaveText('0')
  await page.keyboard.up('w')
  expect(errors).toEqual([])
})
