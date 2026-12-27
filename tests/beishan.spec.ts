import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, type Route, test } from '@playwright/test'
import { openGrid } from './navigation.ts'

const atlas =
  /\/(canopy|estate|lotus|materials|spray|willow|bays|expo|garden|shopfronts|weeping-willow|ground)(?:-[\w-]+)?\.webp$/
function watch(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (/Shader Error|WebGL.*(?:INVALID_|OUT_OF_MEMORY)|context lost/i.test(m.text()))
      errors.push(m.text())
  })
  return errors
}
async function drive(page: Page) {
  await openGrid(page)
  await page.click('#start')
  await expect(page.locator('body')).toHaveAttribute('data-status', 'racing', { timeout: 40000 })
  await expect(page.locator('#panel-0 .position')).toContainText('Beishan')
}

test('only Hangzhou requests the Beishan textures and missing foliage never blocks driving', async ({
  page,
}) => {
  test.setTimeout(95000)
  const errors = watch(page)
  const held: Route[] = []
  await page.route(atlas, (r) => {
    held.push(r)
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await openGrid(page)
  expect(held).toHaveLength(0)
  await page.goto('/?lang=en#city/hangzhou', { waitUntil: 'domcontentloaded' })
  await drive(page)
  await expect.poll(() => held.length).toBe(12)
  // Four facade styles and two ground materials share their source sheets.
  for (const name of ['bays', 'ground'])
    expect(held.filter((r) => r.request().url().includes(`/${name}-`))).toHaveLength(1)
  await Promise.all(
    held.map((route) =>
      /\/(?:spray|garden)-/.test(route.request().url()) ? route.abort() : route.continue(),
    ),
  )
  await page.keyboard.down('w')
  try {
    await expect(page.locator('#panel-0 .current')).not.toHaveText('0.00', { timeout: 12000 })
  } finally {
    await page.keyboard.up('w')
  }
  expect(errors).toEqual([])
})

test('the portable build includes the waterfront with no external images', async ({ page, context }) => {
  test.setTimeout(85000)
  const errors = watch(page)
  const external: string[] = []
  page.on('request', (r) => {
    if (r.resourceType() === 'image' && !r.url().startsWith('data:') && !r.url().startsWith('blob:'))
      external.push(r.url())
  })
  // WebKit's offline switch can block file:// itself. Deny every network
  // request but allow the local document and its embedded data URLs.
  await context.route(/^https?:\/\//, (route) => route.abort('internetdisconnected'))
  await page.goto(`${pathToFileURL(resolve('dist/APEX-DUEL.html')).href}?lang=en#city/hangzhou`)
  await drive(page)
  expect(external).toEqual([])
  expect(errors).toEqual([])
})
