import {
  type Livery,
  type LiveryOptions,
  liveryFor,
  numberText,
  paints,
  patterns,
  sameLivery,
} from '../game/livery.ts'
import type { Player } from '../game/race.ts'
import type { Model } from '../game/vehicles.ts'
import { pick, tr } from '../i18n.ts'
import { modelScheme } from './car-liveries.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'
import { customButtons, paintEditor, syncEditor } from './paint-editor.ts'
import type { PresetBook } from './preset-book.ts'

type Section = 'models' | 'appearance' | 'tuning' | 'presets'
export function schemeBar(id: Player) {
  const title = pick('配色方案', 'Color schemes')
  const hint = pick(
    `开启后 P${id + 1} 的所有车型共用当前涂装，关闭后恢复各车的配色。`,
    `Use this livery on all P${id + 1} cars. Turn off to restore individual liveries.`,
  )
  return `<div class="scheme-bar">
    <div role="group" class="schemes" aria-label="${title}">
      <span>${title}</span>
      ${[0, 1, 2].map((i) => `<button type="button" data-scheme="${i}"><i></i>${numberText(i + 1)}</button>`).join('')}
    </div>
    <label class="livery-scope" title="${hint}">${pick('全局涂装', 'Global livery')}
      <input type="checkbox" role="switch" id="global-livery" name="global" aria-description="${hint}">
    </label>
  </div>`
}

// Only the full Presets tab restores tuning. These three shortcuts take
// just the appearance from the same slots, or show the model's stock looks.
export function bindSchemes(
  book: PresetBook,
  id: Player,
  apply: (look: LiveryOptions, saved: boolean) => void,
) {
  const buttons = [...el('garage-options').querySelectorAll<HTMLButtonElement>('[data-scheme]')]
  const toggle = el<HTMLInputElement>('global-livery')
  let shown: Model | undefined
  type Choice = { look: Livery; saved: boolean }
  let choices: Choice[] = []
  let picked = -1
  return (model: Model, current: Livery, global: boolean) => {
    toggle.checked = global
    if (el('appearance').hidden) {
      shown = undefined
      return
    }
    if (shown !== model) {
      shown = model
      picked = -1
      choices = buttons.map((button, index) => {
        const saved = book.get(id, model, index)
        const source = saved?.setup ?? modelScheme(model, index)
        const look = liveryFor(id, source)
        const { palette, pattern, raceNumber } = look
        const label = saved ? pick('已存方案', 'Saved preset') : pick('原厂配色', 'Factory scheme')
        const title = `${label} ${numberText(index + 1)} · ${palette.name} · ${patterns[pattern].name}${saved ? ` · #${numberText(raceNumber)}` : ''}`
        button.title = title
        button.setAttribute('aria-label', title)
        button.toggleAttribute('data-saved', !!saved)
        button.style.setProperty('--base', palette.color)
        button.style.setProperty('--accent', palette.accent)
        button.onclick = () => {
          picked = index
          apply(source, !!saved)
        }
        return { look, saved: !!saved }
      })
    }
    // Two tunes can use the same colors. Keep only the chosen swatch active.
    const matches = ({ look, saved }: Choice) =>
      sameLivery(current, saved ? look : { ...look, raceNumber: current.raceNumber })
    if (picked < 0 || !matches(choices[picked])) picked = choices.findIndex(matches)
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(index === picked))
    })
  }
}

export function finishPanel() {
  return `<div id="appearance" hidden>
    <div id="paint-presets">
    <fieldset class="palette"><legend>${tr('车漆')} <span id="paint-name"></span></legend>
    ${paints
      .map(
        ({ name, color, shade }, i) =>
          `<label title="${name}" style="--base:${color};--shade:${shade}"><input type="radio" name="paint" value="${i}" aria-label="${name}">${icon('check')}</label>`,
      )
      .join('')}
    </fieldset>
    ${customButtons()}
    <fieldset class="decals"><legend>${tr('涂装')}</legend>
    ${patterns
      .map(
        ({ name, description }, i) =>
          `<label title="${description}"><input type="radio" name="pattern" value="${i}"><i aria-hidden="true"></i>${name}</label>`,
      )
      .join('')}
    </fieldset>
    <small id="pattern-hint" aria-live="polite"></small>
    </div>
    ${paintEditor()}
  </div>`
}

export function updateFinish(style: Livery) {
  const state = el('appearance')
  const { paint, pattern, palette: choice } = style
  for (const input of state.querySelectorAll<HTMLInputElement>('input[type=radio]')) {
    input.checked =
      Number(input.value) === (input.name === 'paint' ? (choice.custom ? -1 : paint) : pattern)
  }
  state.style.setProperty('--base', choice.color)
  state.style.setProperty('--shade', choice.shade)
  state.style.setProperty(
    '--stripe',
    choice.custom ? choice.accent : paint === 2 || paint === 6 ? '#15253a' : '#fff',
  )
  state.style.setProperty('--detail', choice.accent)
  el('paint-name').textContent = choice.name
  el('pattern-hint').textContent = patterns[pattern].description
  syncEditor(style)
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
  form.classList.toggle('storing', name === 'presets')
  const submit = form.querySelector('.action span')
  if (submit)
    submit.textContent = {
      models: tr('确认选车'),
      appearance: tr('确认涂装'),
      tuning: tr('确认调校'),
      presets: tr('确认用车'),
    }[name]
  if (name === 'models')
    form
      .querySelector('input[name="vehicle"]:checked')
      ?.parentElement?.scrollIntoView({ block: 'nearest' })
}
