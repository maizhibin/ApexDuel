import { liveryFor, numberText, patterns } from '../game/livery.ts'
import type { Player } from '../game/race.ts'
import { compounds } from '../game/setup.ts'
import { vehicles } from '../game/vehicles.ts'
import { english, pick, tr } from '../i18n.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'
import type { Preset, PresetBook } from './preset-book.ts'

type Action = 'save' | 'load' | 'remove'
const number = (i: number) => String(i + 1).padStart(2, '0')

export function showPresets(
  book: PresetBook,
  player: Player,
  current: () => Preset,
  apply: (preset: Preset) => void,
) {
  const model = current().vehicle
  const list = el('preset-list')
  const status = el('preset-message')
  let pending: { index: number; action: Action; original: string } | undefined
  let selected: number | undefined
  function card(index: number) {
    const item = book.get(player, model, index)
    const label = `${pick('方案', 'Preset')} ${number(index)}`
    const badge = `<i class="preset-index">${number(index)}</i>`
    if (!item)
      return `<button type="button" class="preset-empty" aria-label="${label} ${tr('存入当前方案')}" data-save-preset="${index}">${badge}<span>${tr('存入当前方案')}</span><b aria-hidden="true">＋</b></button>`
    const { setup } = item
    const overwriting = pending?.index === index && pending.action === 'save'
    const removing = pending?.index === index && pending.action === 'remove'
    const { palette, raceNumber, pattern } = liveryFor(player, setup)
    const detail = [
      setup.tyre === 'auto' ? tr('自动选胎') : compounds[setup.tyre].name,
      setup.manual ? 'MT' : 'AT',
    ]
    if (setup.maximum) detail.push(`${setup.maximum} km/h`)
    if (book.transient(player, model, index)) detail.push(tr('仅本页'))
    const car = vehicles[model]
    const title = `${tr('载入')}${english ? ' ' : ''}${label} · ${car.name} · ${palette.name} · ${patterns[pattern].name} · ${english ? '#' : ''}${raceNumber}${pick(' 号 ·', ' ·')} ${detail.join(' · ')}`
    return `<div class="preset-slot" style="--base:${palette.color};--stripe:${palette.accent}" ${selected === index ? 'data-selected' : ''}>
      <button type="button" data-load-preset="${index}" title="${title}" aria-label="${title}">
        ${badge}<span class="preset-name"><span>${palette.name} · ${patterns[pattern].name}</span> <b>#${numberText(raceNumber)}</b></span>
        <small>${detail.join(' · ')}</small>
        <em>${selected === index ? icon('check') : tr('载入')}</em>
      </button>
      <button type="button" data-save-preset="${index}" aria-label="${overwriting ? pick('确认覆盖', 'Confirm replacing') : tr('覆盖')}${english ? ' ' : ''}${label}" ${overwriting ? 'data-confirm' : ''}>${overwriting ? tr('确认覆盖') : tr('覆盖')}</button>
      <button type="button" data-remove-preset="${index}" title="${tr('删除')}${english ? ' ' : ''}${label}" aria-label="${removing ? pick('确认删除', 'Confirm deleting') : tr('删除')}${english ? ' ' : ''}${label}" ${removing ? 'data-confirm' : ''}>${removing ? tr('确认删除') : icon('trash')}</button>
    </div>`
  }
  function render(message: string, index?: number, action?: Action) {
    list.innerHTML = [0, 1, 2].map(card).join('')
    status.textContent = message
    if (index === undefined) return
    const target =
      list.querySelector<HTMLButtonElement>(`[data-${action}-preset="${index}"]`) ??
      list.querySelector<HTMLButtonElement>(`[data-save-preset="${index}"]`)
    target?.focus({ preventScroll: true })
  }
  render(`${vehicles[model].short} · ${pick('保存涂装和调校', 'Save livery and tune')}`)
  list.onclick = (event) => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    const { savePreset, loadPreset, removePreset } = button.dataset
    const index = Number(savePreset ?? loadPreset ?? removePreset)
    const action: Action =
      loadPreset !== undefined ? 'load' : removePreset !== undefined ? 'remove' : 'save'
    const previous = pending
    pending = undefined
    const item = book.get(player, model, index)
    if (action === 'load') {
      if (!item) return render(tr('方案已变更，请重新选择'), index, 'save')
      apply(item)
      selected = index
      return render(
        `${tr('已载入方案')} ${number(index)}${pick('，点「确认用车」上场', '. Select “Use car” to apply it.')}`,
        index,
        'load',
      )
    }
    if (item) {
      const original = JSON.stringify(item)
      if (previous?.action !== action || previous.index !== index || previous.original !== original) {
        pending = { action, index, original }
        return render(
          `${action === 'save' ? pick('再点一次覆盖方案', 'Tap again to replace preset') : pick('再点一次删除方案', 'Tap again to delete preset')} ${number(index)} · ${vehicles[item.vehicle].short}`,
          index,
          action,
        )
      }
    }
    const save = action === 'save'
    const stored = save ? book.save(player, index, current()) : book.remove(player, model, index)
    if (save) selected = index
    else if (selected === index) selected = undefined
    render(
      `${pick('方案', 'Preset')} ${number(index)} ${save ? pick('已存入', 'saved') : pick('已删除', 'deleted')}${stored ? '' : ` ${tr('· 仅本页有效')}`}`,
      index,
      save ? 'load' : 'save',
    )
  }
  if (document.body.hasAttribute('data-pad-nav'))
    list.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
}
