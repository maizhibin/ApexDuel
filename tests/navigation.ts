import { expect, type Page } from '@playwright/test'

// Legacy grid scenarios enter through the visible paddock navigation. Shared
// links can already open the grid and display a preview there.
export async function openGrid(page: Page) {
  const body = page.locator('body')
  await expect(body).toHaveAttribute('data-status', 'grid', { timeout: 20000 })
  await expect(body).toHaveAttribute('data-screen', /^(tracks|grid)$/, { timeout: 20000 })
  if ((await body.getAttribute('data-screen')) === 'tracks') await page.locator('#grid-preview').click()
  await expect(body).toHaveAttribute('data-screen', 'grid', { timeout: 20000 })
}
