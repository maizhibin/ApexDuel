import { dailyRace } from '../game/daily.ts'
import type { Rules } from '../game/vehicles.ts'
import { pick, tr, trackText } from '../i18n.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'
import { showLayouts } from './layouts.ts'

// Only submit can change the grid. A copied link describes this draft
// even if its recipient opens it after midnight.
export function bindDaily(mode: Rules['mode']) {
  const button = el<HTMLButtonElement>('daily')
  const form = el<HTMLFormElement>('options')
  const initial = button.innerHTML
  function edited() {
    if (!button.hasAttribute('data-filled')) return
    button.removeAttribute('data-filled')
    button.setAttribute('aria-label', tr('填入今日推荐'))
    button.innerHTML = initial
  }
  form.addEventListener('change', (event) => {
    const field = event.target
    if (field instanceof HTMLInputElement && !['guide', 'ghost'].includes(field.name)) edited()
  })
  button.parentElement?.addEventListener('change', edited)
  el('circuits').addEventListener('click', (event) => {
    if ((event.target as Element).closest('button')) edited()
  })
  function choose(name: string, value: string | number) {
    const radio = form.elements.namedItem(name)
    if (radio instanceof RadioNodeList) radio.value = String(value)
    else if (radio instanceof HTMLInputElement && radio.value === String(value)) radio.checked = true
  }
  button.onclick = () => {
    const { circuit, rules, laps } = dailyRace(mode)
    showLayouts(circuit.series)
    choose('layout', circuit.index)
    el('active-route').textContent = trackText(circuit.name)
    choose('direction', circuit.reversed ? 'reverse' : 'forward')
    choose('time', rules.time)
    choose('weather', rules.weather)
    if (mode !== 'trial') {
      if (rules.city) {
        choose('city-mode', 'race')
        choose('traffic', rules.city.traffic)
      }
      choose('laps', laps)
      choose('opponents', rules.opponents ?? rules.duelOpponents ?? 0)
      if (rules.difficulty) choose('difficulty', rules.difficulty)
    }
    // Reuse the ordinary forecast, opponent controls and clipboard invalidation.
    for (const name of ['opponents', 'weather'])
      form
        .querySelector(`[name="${name}"]:checked`)
        ?.dispatchEvent(new Event('change', { bubbles: true }))
    button.setAttribute('data-filled', '')
    button.setAttribute('aria-label', tr('已填入今日推荐，可修改并确认设置'))
    button.innerHTML = `${icon('check')}<span><b>${pick('今日', 'Daily ')}</b>${pick('已选', 'Loaded')}</span>`
  }
}
