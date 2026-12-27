import { type Circuit, circuits } from '../game/circuit.ts'
import { english, pick, tr, trackText } from '../i18n.ts'
import { cityCard, osm } from './city.ts'
import { el, mapPath } from './hud.ts'
import { icon } from './icons.ts'

const groups = {
  original: circuits.filter((c) => c.series === 'original'),
  f1: circuits.filter((c) => c.series === 'f1'),
  ring: circuits.filter((c) => c.series === 'ring'),
  city: circuits.filter((c) => c.series === 'city'),
}
type Series = keyof typeof groups

// The setup card uses the same vertical profile as the tyres and cameras.
// Both directions start at the same point on the timing line.
function elevation(c: Circuit) {
  if (!c.elevated) return ''
  const samples = Array.from({ length: 201 }, (_, i) => c.heightAt((i * c.length) / 200))
  // Find the actual high and low points. The 200-pixel sparkline skips
  // up to 104 m at a time, including the bottom of Breidscheid.
  const heights = c.surveyed ? c.samples.map((p) => p.height) : samples
  const top = Math.max(...heights)
  const range = top - Math.min(...heights)
  if (c.series === 'original')
    return `<em class="relief">${pick('高差', 'Δ')} ${Math.round(range)} m</em>`
  const line = samples.map((h, x) => `${x},${(1 + ((top - h) * 19) / range).toFixed(1)}`).join(' ')
  const label =
    c.series === 'f1' ? `${pick('高差', 'Δ')} ${range.toFixed(1)}` : `${tr('高差')} ${Math.round(range)}`
  return `<em class="relief">${label} m</em>
    <svg class="profile" viewBox="0 0 200 24" aria-hidden="true" preserveAspectRatio="none">
      <polygon points="0,24 ${line} 200,24" fill="currentColor" opacity=".14"/>
      <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
    </svg>`
}

function cards(group: Series, selected: Circuit) {
  const list = groups[group]
    .map((c) => {
      if (group === 'city') return cityCard(c, selected)
      const distance = (c.length / 1000).toFixed(c.country ? 3 : 2)
      const fjord = c.theme === 'fjord'
      return `<label class="layout"${fjord ? ' data-fjord' : ''}>
      <input type="radio" name="layout" value="${c.index}" ${selected.index === c.index ? 'checked' : ''}>
      ${mapPath(c).svg}
      <strong>${trackText(c.name)}${group === 'ring' && !english ? '<small>NORDSCHLEIFE</small>' : ''}</strong>
      <span>${trackText(c.country || c.difficulty)} · ${distance} km${elevation(c)}</span>
      ${fjord ? `<em class="night-tip">${icon('night')}${tr('推荐夜晚')}</em>` : ''}
    </label>${
      group === 'ring'
        ? `<div class="ring-source">${osm}
      <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener noreferrer">© GeoBasis-DE / LVermGeoRP · dl-de/by-2-0</a>
      <a href="https://github.com/maizhibin/ApexDuel/blob/main/docs/${english ? 'en/' : ''}NORDSCHLEIFE.md" target="_blank" rel="noopener noreferrer">${pick('数据处理说明', 'Data notes')}</a></div>`
        : ''
    }`
    })
    .join('')
  if (group !== 'f1') return list
  return `${list}<div class="ring-source gp-source">${osm}
    <a href="https://github.com/maizhibin/ApexDuel/blob/main/docs/${english ? 'en/' : ''}GRAND-PRIX.md" target="_blank" rel="noopener noreferrer">${pick('高程说明', 'Data notes')}</a>
  </div>`
}

export function directionPanel(circuit: Circuit) {
  return `<div class="direction" role="group" aria-label="${tr('行驶方向')}">
    <label><input type="radio" name="direction" form="options" value="forward" ${circuit.reversed ? '' : 'checked'}>${icon('right')}${tr('正向')}</label>
    <label><input type="radio" name="direction" form="options" value="reverse" ${circuit.reversed ? 'checked' : ''}>${icon('left')}${tr('反向')}</label>
  </div>`
}

export function layoutPanel(circuit: Circuit) {
  const current = circuit.series
  const tab = (group: Series, text: string) => {
    const active = group === current
    const index = (active ? circuit : groups[group][0]).index
    const count = groups[group].length
    return `<button type="button" data-cmd="${group}" data-choice="${index}" aria-pressed="${active}" aria-controls="layouts">${text}${count > 1 ? `<b>${count}</b>` : ''}</button>`
  }
  return `<fieldset id="circuits">
    <legend><span>${tr('选择赛道')}</span>${tab('original', tr('原创赛道'))}${tab('f1', tr('F1 赛道'))}${tab('ring', tr('纽北'))}${tab('city', pick('城市', 'City'))}</legend>
    <div id="layouts" class="layouts" data-group="${current}">${cards(current, circuit)}</div>
  </fieldset>`
}

export function showLayouts(group: Series) {
  const list = el('layouts')
  if (list.dataset.group === group) return
  const selected = list.querySelector<HTMLInputElement>('input:checked')
  for (const tab of el('circuits').querySelectorAll('button')) {
    const active = tab.dataset.cmd === group
    tab.setAttribute('aria-pressed', String(active))
    if (tab.dataset.cmd === list.dataset.group && selected) tab.dataset.choice = selected.value
    if (active) list.innerHTML = cards(group, circuits[Number(tab.dataset.choice)])
  }
  list.dataset.group = group
}
