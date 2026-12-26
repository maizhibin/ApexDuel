import type { Car, Race } from '../game/race.ts'
import { blindSpots } from '../game/spotter.ts'
import { tr } from '../i18n.ts'

const key = 'apex.spotter'
let enabled = true

export function bindSpotter(dialog: HTMLElement) {
  try {
    enabled = localStorage.getItem(key) !== 'off'
  } catch {
    // The switch still works for the session with storage disabled.
  }
  document.body.toggleAttribute('data-spotter', enabled)
  dialog.addEventListener('change', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || target.id !== 'spotter-option') return
    enabled = target.checked
    document.body.toggleAttribute('data-spotter', enabled)
    try {
      localStorage.setItem(key, enabled ? 'on' : 'off')
    } catch {
      // Keep the in-memory preference.
    }
  })
}

function arrow(level: number, edge = '') {
  return `<span class="spotter" data-side="${edge}" data-level="${level}" aria-hidden="true">
    <svg viewBox="0 0 28 36" fill="currentColor">
      <path d="M11 2h7l9 16-9 16h-7l9-16Z"/>
      <path d="M1 2h6l9 16-9 16H1l9-16Z"/>
    </svg>
  </span>`
}

export function spotterOption() {
  return `<div class="spotter-setting">
    <label for="spotter-option">${tr('盲区提示')}</label>
    <span id="spotter-key">${arrow(1)}${tr('侧后接近')} ${arrow(2)}${tr('并排危险')}</span>
    <input type="checkbox" role="switch" id="spotter-option" aria-describedby="spotter-key" ${enabled ? 'checked' : ''}>
  </div>`
}

export function sideSignals(panel: HTMLElement) {
  panel.insertAdjacentHTML('beforeend', arrow(0, 'left') + arrow(0, 'right'))
  const [left, right] = panel.querySelectorAll<HTMLElement>('.spotter')
  const scan = blindSpots()
  let l = 0,
    r = 0
  return (race: Race, car: Car) => {
    const signal = enabled && scan(race, car)
    const nextL = signal ? signal.left : 0
    const nextR = signal ? signal.right : 0
    if (l !== nextL) {
      l = nextL
      left.dataset.level = String(l)
    }
    if (r !== nextR) {
      r = nextR
      right.dataset.level = String(r)
    }
  }
}
