import { Color, SRGBColorSpace } from 'three'
import { hexColor, type Livery, type LiveryOptions, liveryFor, numberText } from '../game/livery.ts'
import { pick, tr } from '../i18n.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'

const channels = [
  ['hue', tr('色相'), 360, 3],
  ['saturation', tr('饱和度'), 100, 1],
  ['lightness', tr('明度'), 100, 1],
] as const
const parts = [
  ['primaryColor', tr('主色')],
  ['accentColor', tr('强调色')],
] as const
type Part = (typeof parts)[number][0]
const input = (id: string) => el<HTMLInputElement>(id)

export function customButtons() {
  return `<div class="custom-row">
    ${parts.map(([key, name]) => `<button type="button" data-edit="${key}" aria-label="${pick('自定义', 'Custom ')}${name}"><i></i>${name}</button>`).join('')}
    <button type="button" data-edit="raceNumber" aria-label="${tr('自定义比赛号码')}">${tr('车号')} <b id="number-preview"></b></button>
  </div>`
}

export function paintEditor() {
  return `<div id="paint-editor" hidden>
    <div class="paint-toolbar">
      <button type="button" id="back-to-paints">${icon('left')}${tr('预设涂装')}</button>
      <button type="button" id="restore-paint">${icon('restart')}${tr('恢复出厂')}</button>
    </div>
    <div class="custom-row">
      <button type="button" data-color="primaryColor"><i></i>${tr('主色')}</button>
      <button type="button" id="swap-paints" aria-label="${tr('交换主色和强调色')}" title="${tr('交换主色和强调色')}">${icon('swap')}</button>
      <button type="button" data-color="accentColor"><i></i>${tr('强调色')}</button>
    </div>
    <div class="color-sample">
      <i></i><span>HEX</span>
      <input id="paint-code" type="text" aria-label="${tr('六位十六进制色值')}" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">
    </div>
    <div class="color-mix">
      ${channels
        .map(
          ([key, label, max, step]) => `<div>
        <span>${label}</span>
        <input id="${key}" type="range" min="0" max="${max}" step="${step}" aria-label="${label}">
        <output for="${key}" id="${key}-value"></output>
      </div>`,
        )
        .join('')}
    </div>
    <div class="plate">
      <span>${tr('车号')}</span>
      <input id="race-number" type="range" min="1" max="99" step="1" aria-label="${tr('比赛号码')}">
      <input id="number-code" type="text" aria-label="${tr('输入比赛号码，01 至 99')}" inputmode="numeric" autocomplete="off" maxlength="2" enterkeyhint="done">
    </div>
  </div>`
}

function readChannels() {
  const [h, s, l] = channels.map(([key, , max]) => {
    const range = input(key)
    const value = range.value + (max === 360 ? '°' : '%')
    range.setAttribute('aria-valuetext', value)
    el(`${key}-value`).textContent = value
    return range.valueAsNumber
  })
  const panel = el('paint-editor')
  panel.style.setProperty('--h', String(h))
  panel.style.setProperty('--s', `${s}%`)
  panel.style.setProperty('--l', `${l}%`)
  return `#${new Color().setHSL(h / 360, s / 100, l / 100, SRGBColorSpace).getHexString()}`
}

function setChannels(hex: string) {
  const { h, s, l } = new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace)
  input('hue').valueAsNumber = Math.round(h * 360)
  input('saturation').valueAsNumber = Math.round(s * 100)
  input('lightness').valueAsNumber = Math.round(l * 100)
  readChannels()
}

export function syncEditor({ raceNumber, palette }: Livery) {
  const number = numberText(raceNumber)
  el('number-preview').textContent = number
  const panel = el('paint-editor')
  if (panel.hidden) return
  const hex = panel.dataset.part === 'accentColor' ? palette.accent : palette.color
  if (document.activeElement !== input('paint-code')) input('paint-code').value = hex.toUpperCase()
  if (document.activeElement !== input('number-code')) input('number-code').value = number
  input('race-number').valueAsNumber = raceNumber
  input('race-number').style.setProperty('--part', `${((raceNumber - 1) * 100) / 98}%`)
  input('race-number').setAttribute('aria-valuetext', number)
}

// Rebind only when the dialog gets new markup. The mechanical reset may replace
// the draft object; never keep a reference to an obsolete draft or to grid rules.
export function bindFinish(
  id: number,
  current: () => LiveryOptions,
  preview: () => void,
  stock: () => LiveryOptions,
) {
  const root = el('appearance')
  const presets = el('paint-presets')
  const editor = el('paint-editor')
  let part: Part = 'primaryColor'
  let trigger: HTMLButtonElement | undefined
  let frame = 0
  const selected = () => liveryFor(id, current())
  const hex = () => (part === 'primaryColor' ? selected().palette.color : selected().palette.accent)
  function update() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (root.closest('dialog[open]')) preview()
    })
  }
  // A quick press on confirm after a drag still transfers the last preview to
  // the race rather than leaving a stale candidate in the showroom.
  root.closest('form')?.addEventListener('submit', () => {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
      preview()
    }
  })
  function select(next: Part) {
    part = next
    editor.dataset.part = part
    for (const button of editor.querySelectorAll<HTMLButtonElement>('[data-color]'))
      button.setAttribute('aria-pressed', String(button.dataset.color === part))
    setChannels(hex())
    syncEditor(selected())
  }
  function back() {
    editor.hidden = true
    presets.hidden = false
    trigger?.focus({ preventScroll: true })
  }
  function preset(paint: number) {
    const draft = current()
    draft.paint = paint
    delete draft.primaryColor
    delete draft.accentColor
  }
  for (const button of presets.querySelectorAll<HTMLButtonElement>('[data-edit]')) {
    button.onclick = () => {
      trigger = button
      presets.hidden = true
      editor.hidden = false
      select(button.dataset.edit === 'accentColor' ? 'accentColor' : 'primaryColor')
      input(button.dataset.edit === 'raceNumber' ? 'race-number' : 'hue').focus({ preventScroll: true })
    }
  }
  for (const [key] of parts) {
    const button = editor.querySelector<HTMLButtonElement>(`[data-color="${key}"]`)
    if (button) button.onclick = () => select(key)
  }
  el('back-to-paints').onclick = back
  el('restore-paint').onclick = () => {
    const defaults = liveryFor(id, stock())
    preset(defaults.paint)
    const draft = current()
    draft.pattern = defaults.pattern
    delete draft.raceNumber
    back()
    preview()
  }
  el('swap-paints').onclick = () => {
    const { color, accent } = selected().palette
    current().primaryColor = accent
    current().accentColor = color
    select(part)
    update()
  }
  const code = input('paint-code')
  const plate = input('number-code')
  for (const field of [code, plate]) {
    field.onfocus = () => field.select()
    field.onkeydown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        input(field === code ? 'hue' : 'race-number').focus({ preventScroll: true })
      }
    }
    field.onblur = () => {
      field.removeAttribute('aria-invalid')
      field.value = field === code ? hex().toUpperCase() : numberText(selected().raceNumber)
    }
  }
  root.addEventListener('input', (event) => {
    const field = event.target
    if (!(field instanceof HTMLInputElement)) return
    event.stopPropagation()
    const draft = current()
    if (field.name === 'paint') preset(Number(field.value))
    else if (field.name === 'pattern') draft.pattern = Number(field.value)
    else if (field === code) {
      const color = hexColor(field.value.startsWith('#') ? field.value : `#${field.value}`)
      field.setAttribute('aria-invalid', String(!color))
      if (!color) return
      draft[part] = color
      setChannels(color)
    } else if (field === plate) {
      const number = Number(field.value)
      const valid = /^\d{1,2}$/.test(field.value) && number >= 1
      field.setAttribute('aria-invalid', String(!valid))
      if (!valid) return
      draft.raceNumber = number
    } else if (field.id === 'race-number') draft.raceNumber = field.valueAsNumber
    else draft[part] = readChannels()
    update()
  })
  return () => {
    if (!editor.hidden) select(part)
  }
}
