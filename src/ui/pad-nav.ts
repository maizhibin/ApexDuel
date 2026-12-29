import type { Command } from '../game/gamepad.ts'

const directions = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
const cards = '#selection [data-track], #selection [data-car]'

export function padNavigation(dialog: HTMLDialogElement, start: HTMLElement) {
  const clear = (event: Event) => {
    document.body.removeAttribute('data-pad-nav')
    document.body.toggleAttribute('data-key-nav', event.type === 'keydown')
  }
  document.addEventListener('pointerdown', clear, true)
  document.addEventListener('keydown', clear, true)
  function bounds(node: HTMLElement) {
    return (node.closest('label') ?? node).getBoundingClientRect()
  }
  function adjust(node: HTMLElement, sign: number) {
    if (node instanceof HTMLSelectElement) {
      const count = node.options.length
      node.selectedIndex = (node.selectedIndex + sign + count) % count
      node.dispatchEvent(new Event('change', { bubbles: true }))
    } else if (node instanceof HTMLInputElement && node.type === 'range') {
      node.stepUp(sign)
      node.dispatchEvent(new Event('input', { bubbles: true }))
    } else return false
    return true
  }
  return (action: Command) => {
    const scope = dialog.open ? dialog : document.body
    const screen = !dialog.open && document.body.dataset.screen
    const primary = screen === 'tracks' ? 'track-next' : screen === 'cars' ? 'car-start' : undefined
    const nodes = [
      ...scope.querySelectorAll<HTMLElement>(
        'button:enabled:not([tabindex="-1"]),input:enabled,select:enabled',
      ),
    ].filter((node) => {
      if (primary) {
        if (
          !node.closest('#selection, .topbar') ||
          node.closest('[inert], [hidden], [aria-hidden=true]')
        )
          return false
        if (getComputedStyle(node).visibility !== 'visible') return false
      }
      return node.getClientRects().length && bounds(node).width > 0
    })
    if (!nodes.length) return
    const active = document.activeElement as HTMLElement
    const initial = dialog.open
      ? (dialog.querySelector<HTMLElement>('.action') ?? nodes[0])
      : primary
        ? (nodes.find((node) => node.id === primary) ?? nodes[0])
        : start
    const navigating = document.body.hasAttribute('data-pad-nav')
    const current =
      nodes.includes(active) && (dialog.open || navigating || (primary && action !== 'confirm'))
        ? active
        : initial
    document.body.removeAttribute('data-key-nav')
    document.body.setAttribute('data-pad-nav', '')
    if (action === 'confirm') {
      if (current instanceof HTMLSelectElement) adjust(current, 1)
      else current.click()
      return
    }
    if (action !== 'left' && action !== 'right' && action !== 'up' && action !== 'down') return
    const [dx, dy] = directions[action]
    if (dx && adjust(current, dx)) return
    // The preview separates the Livery tab and the swatches. Keep Down
    // predictable when the color palette moves below the car on a phone.
    if (action === 'down' && current.id === 'paint') {
      const swatches = nodes.filter((node) => node.hasAttribute('data-scheme'))
      const active = swatches.find((node) => node.getAttribute('aria-pressed') === 'true')
      if (swatches.length) return (active ?? swatches[0]).focus({ preventScroll: true })
    }
    // A scrolled strip can put a neighbouring card behind a clipped edge.
    // Follow its DOM order even when the next item is entirely out of view.
    const onStrip = primary && current.matches(cards)
    if (onStrip && dx) {
      const row = nodes.filter((node) => node.matches(cards))
      const next = row[row.indexOf(current) + dx]
      if (next) {
        next.focus({ preventScroll: true })
        next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      return
    }
    // Match the visible layout, including radio labels with visually hidden
    // inputs. This keeps navigation valid when a phone rotates or a tab changes.
    const from = bounds(current)
    let best = Infinity
    let choice: HTMLElement | undefined
    for (const node of nodes) {
      if (node === current) continue
      if (onStrip && dy && node.matches(cards)) continue
      // Preserve the direct Up shortcut from Start to Race setup. The
      // lake shortcut remains reachable by moving down from the toolbar.
      if (current === start && action === 'up' && node.id === 'city-go') continue
      const to = bounds(node)
      const x = to.x + (to.width - from.width) * 0.5 - from.x
      const y = to.y + (to.height - from.height) * 0.5 - from.y
      const ahead = x * dx + y * dy
      if (ahead < 4) continue
      // A full-width track tile is directly below every column. Prioritise
      // overlapping radio labels. Round the centre tie-break so a subpixel
      // shift during the dialog transition cannot swap the two columns.
      const sameGrid = dy && current.matches('input[name=layout]') && node.matches('input[name=layout]')
      const side = sameGrid
        ? Math.max(Math.round(Math.abs(x) * 0.01), Math.abs(x) - Math.abs(to.width - from.width) / 2)
        : Math.abs(x * dy - y * dx)
      // A narrow phone puts the tabs closer than the adjacent track.
      // Horizontal presses still move to the next tile in the same row.
      const adjacent =
        dx &&
        Math.abs(y) < 2 &&
        current.matches('input[name=layout]') &&
        node.matches('input[name=layout]')
      const score = adjacent ? -1 / ahead : ahead + side * 1.8 + (side * side) / Math.max(40, ahead)
      if (score < best) {
        best = score
        choice = node
      }
    }
    const next = choice ?? current
    next.focus({ preventScroll: true })
    ;(next.closest('label') ?? next).scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}
