import { paints, patterns } from '../game/livery.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'

type Section = 'models' | 'appearance' | 'tuning'
export function finishPanel() {
  return `<div id="appearance" hidden>
    <fieldset class="palette"><legend>车漆 <span id="paint-name"></span></legend>
    ${paints
      .map(
        ({ name, color, shade }, i) =>
          `<label title="${name}" style="--base:${color};--shade:${shade}"><input type="radio" name="paint" value="${i}" aria-label="${name}">${icon('check')}</label>`,
      )
      .join('')}
    </fieldset>
    <fieldset class="decals"><legend>涂装</legend>
    ${patterns
      .map(
        ({ name, description }, i) =>
          `<label title="${description}"><input type="radio" name="pattern" value="${i}"><i aria-hidden="true"></i>${name}</label>`,
      )
      .join('')}
    </fieldset>
    <small id="pattern-hint" aria-live="polite"></small>
  </div>`
}

export function updateFinish(paint: number, pattern: number) {
  const state = el('appearance')
  for (const input of state.querySelectorAll<HTMLInputElement>('input')) {
    input.checked = Number(input.value) === (input.name === 'paint' ? paint : pattern)
  }
  const choice = paints[paint]
  state.style.setProperty('--base', choice.color)
  state.style.setProperty('--shade', choice.shade)
  state.style.setProperty('--stripe', paint === 2 || paint === 6 ? '#15253a' : '#fff')
  state.style.setProperty('--detail', choice.accent)
  el('paint-name').textContent = choice.name
  el('pattern-hint').textContent = patterns[pattern].description
}

export function changeSection(name: Section) {
  const form = el('garage-options')
  for (const button of document.querySelectorAll<HTMLButtonElement>('.garage-tabs button')) {
    const active = button.dataset.cmd === name
    button.setAttribute('aria-pressed', String(active))
    el(button.getAttribute('aria-controls') as string).hidden = !active
  }
  form.classList.toggle('tuning', name === 'tuning')
  form.classList.toggle('painting', name === 'appearance')
  const submit = form.querySelector('.action span')
  if (submit)
    submit.textContent = { models: '确认选车', appearance: '确认涂装', tuning: '确认调校' }[name]
  if (name === 'models')
    form
      .querySelector('input[name="vehicle"]:checked')
      ?.parentElement?.scrollIntoView({ block: 'nearest' })
}
