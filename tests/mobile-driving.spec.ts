import { expect, type Page, test } from '@playwright/test'
import { openGrid } from './navigation.ts'

test.use({ hasTouch: true, isMobile: true, viewport: { width: 852, height: 393 } })

async function loadRace(page: Page, mode: 'solo' | 'duel' = 'solo') {
  await page.addInitScript((mode) => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    localStorage.setItem(
      'apex.garage.v1',
      JSON.stringify({
        mode,
        weather: 'snow',
        vehicles: ['m4', 'm4'],
        opponents: 5,
      }),
    )
  }, mode)
  await page.goto('/')
  await openGrid(page)
  await page.locator('#start').tap()
}

test('only driving surfaces consume native zoom gestures and repeated taps', async ({ page }) => {
  await loadRace(page)
  const gesture = (selector: string, type: string) =>
    page
      .locator(selector)
      .evaluate(
        (node, type) => !node.dispatchEvent(new Event(type, { bubbles: true, cancelable: true })),
        type,
      )
  for (const type of ['gesturestart', 'gesturechange']) {
    expect(await gesture('#track', type)).toBe(true)
  }
  for (const selector of ['#track', '.p1 .joystick', '.p1 .gas', '#rear-0']) {
    expect(await gesture(selector, 'touchstart'), selector).toBe(true)
  }
  expect(await gesture('#camera-0', 'touchstart')).toBe(false)
  await page.locator('#camera-0').tap()
  await expect(page.locator('.p1')).toHaveAttribute('data-view', 'windshield')
  await page.locator('#pause').tap()
  await expect(page.locator('dialog')).toBeVisible()
  expect(await gesture('#track', 'gesturestart')).toBe(false)
  expect(await gesture('dialog', 'touchstart')).toBe(false)
})

test('pinching the track cannot crop the controls even without CSS touch-action', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'CDP supplies a native two-finger gesture')
  await loadRace(page)
  // Exercise the fallback for browsers that let the page handle the pinch.
  await page.addStyleTag({ content: '* { touch-action: auto !important }' })
  const cdp = await page.context().newCDPSession(page)
  for (const distance of [35, 60, 100, 150, 225]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: distance === 35 ? 'touchStart' : 'touchMove',
      touchPoints: [
        { id: 1, x: 426 - distance, y: 180 },
        { id: 2, x: 426 + distance, y: 180 },
      ],
    })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
  const gas = page.locator('.p1 .gas')
  await gas.tap()
  await gas.tap()
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
  await expect(gas).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.p1 .joystick')).toBeInViewport({ ratio: 1 })
})

for (const mode of ['solo', 'duel'] as const) {
  test(`driving alerts leave the instruments, controls and road clear in ${mode}`, async ({
    page,
    browserName,
  }) => {
    await page.clock.install({ time: new Date(2026, 0, 1) })
    await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 2))
    await loadRace(page, mode)
    await page.keyboard.down('w')
    if (mode === 'duel') await page.keyboard.down('ArrowUp')
    for (let i = 0; i < 24; i++) await page.clock.fastForward(250)
    await expect(page.locator('.p1 .feedback.assist')).toHaveText('TCS 介入')
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null
    for (const [width, height, side = 0, bottom = 0] of [
      [852, 393, 55, 18],
      [874, 292, 62, 21],
      [720, 300, 42, 16],
      [568, 250],
      [480, 320],
      [390, 844],
      [320, 480],
      [1194, 834],
      [834, 1194],
    ]) {
      await page.setViewportSize({ width, height })
      await cdp?.send('Emulation.setSafeAreaInsetsOverride', {
        insets: { left: side, right: side, top: 0, bottom },
      })
      const issues = await page.evaluate(() => {
        const problems: string[] = []
        // Freeze concurrent warnings while measuring both HUDs at this aspect ratio.
        for (const arrow of document.querySelectorAll<HTMLElement>('.player .spotter'))
          arrow.dataset.level = '1'
        for (const turn of document.querySelectorAll<HTMLElement>('.player .turn')) {
          turn.hidden = false
          turn.textContent = '右弯 · 刹车'
        }
        for (const panel of document.querySelectorAll<HTMLElement>('.player:not([hidden])')) {
          const badge = panel.querySelector<HTMLElement>('.feedback')
          if (!badge || badge.hidden) throw new Error('Missing driving alert')
          const pane = panel.getBoundingClientRect()
          const protectedAreas = [
            ...panel.querySelectorAll(
              '.speedo, .joystick, .pedals, .paddles button, .turn, .position, .spotter, #order',
            ),
            ...document.querySelectorAll('#map'),
          ]
          for (const manual of [true, false]) {
            panel.toggleAttribute('data-manual', manual)
            for (const message of ['TCS 介入', 'ABS 介入', '尾流跟车', 'Locked · ease brake']) {
              badge.textContent = message
              const rect = badge.getBoundingClientRect()
              const name = [panel.id, manual, message].join(' ')
              if (
                !rect.width ||
                rect.top < pane.top ||
                rect.left < pane.left ||
                rect.right > pane.right ||
                rect.bottom > pane.bottom ||
                badge.scrollWidth > badge.clientWidth + 1
              )
                problems.push(`${name} clipped`)
              // Reserve the road and instrument cluster in the middle of each view.
              if (
                rect.top < pane.top + pane.height * 0.76 &&
                rect.right > pane.left + pane.width * 0.38 &&
                rect.left < pane.left + pane.width * 0.62
              )
                problems.push(`${name} covers instruments`)
              for (const node of protectedAreas) {
                const b = node.getBoundingClientRect()
                if (
                  rect.left < b.right &&
                  rect.right > b.left &&
                  rect.top < b.bottom &&
                  rect.bottom > b.top
                )
                  problems.push(`${name} overlaps ${node.id || node.className}`)
              }
            }
          }
        }
        return problems
      })
      expect(issues, `${width}×${height}`).toEqual([])
    }
  })
}
