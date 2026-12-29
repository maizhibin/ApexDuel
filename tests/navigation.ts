import { expect, type Page } from '@playwright/test'

// Use the same one-click dismissal as a returning driver. File URLs and
// storage-restricted contexts also show the guide on each fresh navigation.
export async function openTracks(page: Page) {
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'tracks', { timeout: 20000 })
  const skip = page.locator('#dialog[open] #brief-skip')
  if (await skip.isVisible()) await skip.click()
}

// Legacy grid scenarios enter through the visible paddock navigation. Shared
// links can already open the grid and display a preview there.
export async function openGrid(page: Page) {
  const body = page.locator('body')
  await expect(body).toHaveAttribute('data-status', 'grid', { timeout: 20000 })
  await expect(body).toHaveAttribute('data-screen', /^(tracks|grid)$/, { timeout: 20000 })
  if ((await body.getAttribute('data-screen')) === 'tracks') {
    await openTracks(page)
    await page.locator('#grid-preview').click()
  }
  await expect(body).toHaveAttribute('data-screen', 'grid', { timeout: 20000 })
}
