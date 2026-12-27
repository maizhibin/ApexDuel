import { timeNames, weatherNames } from '../game/setup.ts'
import { type SharedRace, shareLink } from '../game/share.ts'
import { difficulties, type Rules } from '../game/vehicles.ts'
import { lapCount, pick, tr, trackText } from '../i18n.ts'
import { osm, tourTitle, trafficLabel } from './city.ts'
import { el, mapPath } from './hud.ts'
import { icon } from './icons.ts'

export function shareButton() {
  return `<button id="copy-race" class="secondary" type="button" aria-label="${tr('复制比赛设置链接')}" title="${tr('复制当前比赛设置链接')}">
    ${icon('share')}<span aria-live="polite">${tr('复制链接')}</span>
  </button>
  <div id="manual-copy" hidden>
    <span>${tr('手动复制')}</span>
    <input id="race-link" type="text" aria-label="${tr('比赛设置链接')}" readonly>
    <button id="dismiss-link" type="button" aria-label="${tr('返回比赛设置')}">${icon('close')}</button>
  </div>`
}

export function bindShare(mode: Rules['mode']) {
  const form = el<HTMLFormElement>('options')
  const button = el<HTMLButtonElement>('copy-race')
  const caption = button.querySelector('span') as HTMLElement
  const fallback = el('manual-copy')
  const address = el<HTMLInputElement>('race-link')
  let revision = 0
  function reset() {
    revision++
    fallback.hidden = true
    caption.textContent = tr('复制链接')
    button.removeAttribute('data-copied')
  }
  form.onchange = reset
  el('circuits').onclick = (event) => {
    if ((event.target as Element).closest('button')) reset()
  }
  for (const input of document.querySelectorAll<HTMLInputElement>('.direction input'))
    input.onchange = reset
  function selectAddress() {
    address.focus({ preventScroll: true })
    address.setSelectionRange(0, address.value.length)
    address.scrollLeft = 0
  }
  // WebKit collapses an existing selection after the click on a second tap.
  // Suppress just the primary caret placement, keeping native copy menus.
  address.onmousedown = (event) => {
    if (event.button === 0) event.preventDefault()
  }
  address.onclick = selectAddress
  address.onkeydown = (event) => {
    if (event.key === 'Enter') event.preventDefault()
  }
  el('dismiss-link').onclick = () => {
    reset()
    button.focus()
  }
  button.onclick = async () => {
    const link = shareLink(mode, new FormData(form))
    if (!link) return
    const request = ++revision
    try {
      await navigator.clipboard.writeText(link)
      if (request !== revision || !form.isConnected) return
      button.toggleAttribute('data-copied', true)
      caption.textContent = tr('已复制')
    } catch {
      // Clipboard access may be unavailable on file: or without a user gesture.
      if (request !== revision || !form.isConnected) return
      address.value = link
      fallback.hidden = false
      selectAddress()
    }
  }
}

export function sharePreview({ circuit, rules, laps }: SharedRace) {
  const { mode, weather, time, difficulty } = rules
  const modeName = { solo: tr('单人赛'), duel: tr('本地双人'), trial: tr('单圈计时赛') }[mode]
  const field = rules.city?.tour
    ? `${pick('车流', 'Traffic')} · ${trafficLabel[rules.city.traffic]}`
    : difficulty
      ? `AI × ${rules.opponents ?? rules.duelOpponents} · ${difficulties[difficulty]}`
      : mode === 'duel'
        ? tr('无 AI 对手')
        : tr('独享赛道')
  return `<div class="shared-track">
    ${mapPath(circuit).svg}
    <div><strong>${trackText(circuit.name)}</strong>
    <span>${circuit.reversed ? tr('反向') : tr('正向')} · ${(circuit.length / 1000).toFixed(2)} km · ${rules.city?.tour ? tourTitle : mode === 'trial' ? pick('不限圈数', 'Unlimited laps') : lapCount(laps)}${rules.city && !rules.city.tour ? ` · ${pick('车流', 'Traffic')} ${trafficLabel[rules.city.traffic]}` : ''}</span>
    ${circuit.series === 'city' || circuit.series === 'ring' ? osm : ''}</div>
  </div>
  <div class="shared-details">
    <span>${icon(mode === 'trial' ? 'timer' : mode)}${modeName}</span>
    <span>${field}</span>
    <span>${icon(weather)}${weatherNames[weather]}</span>
    <span>${icon(time === 'day' ? 'clear' : time)}${timeNames[time]}</span>
  </div>
  <p>${tr('仅导入比赛设置，保留车库和纪录。')}</p>`
}
