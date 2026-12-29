import type { Broadcast } from '../game/finish-line.ts'
import {
  type Car,
  driverName,
  finishDeadline,
  formatTime,
  grace,
  type Race,
  standings,
} from '../game/race.ts'
import { teams } from '../game/vehicles.ts'
import { english, pick, tr } from '../i18n.ts'
import { icon } from './icons.ts'
import { gapLabel } from './tower.ts'

function distanceLeft(race: Race, car: Car) {
  return `${Math.max(1, Math.ceil(race.circuit.length * race.laps - car.distance))} m`
}

export function resultGap(race: Race, car: Car) {
  if (car.finish === null)
    return english ? `${distanceLeft(race, car)} left` : `还差 ${distanceLeft(race, car)}`
  if (race.firstFinish === null || race.firstFinish === car.finish) return '—'
  return `+${(car.finish - race.firstFinish).toFixed(3)}`
}

export function finishStatus(race: Race) {
  const status =
    race.ending === 'timeout'
      ? pick('关门时间到', 'Time limit reached')
      : race.ending === 'skipped'
        ? pick('提前结算', 'Ended early')
        : pick('全员完赛', 'All finished')
  const count = race.cars.filter((car) => car.finish !== null).length
  return `<div class="finish-status"><i aria-hidden="true"></i>${pick('比赛结算', 'RACE RESULTS')}<span>${status} · ${count}/${race.cars.length}</span></div>`
}

// Read the space beside the board only on layout changes, not on each draw.
// The same lens shift works for a portrait phone and either half of a duel.
export function actionSpace(
  screen: Pick<DOMRect, 'left' | 'right' | 'width' | 'top' | 'height'>,
  frame: Pick<DOMRect, 'left' | 'right' | 'top'>,
  split: boolean,
) {
  // A centred bottom sheet can be less than half the width of a large tablet.
  const above =
    split || Math.abs(frame.left + frame.right - screen.left - screen.right) < screen.width * 0.1
  return {
    width: above ? 1 : Math.max(0.3, (screen.right - frame.right) / screen.width),
    height: above ? Math.max(0.22, (frame.top - screen.top) / screen.height) : 1,
  }
}

export function finishBoard(root: HTMLElement, skip: () => void) {
  root.innerHTML = `<div class="finish-card">
    <div class="finish-clock"><i aria-hidden="true"></i>${pick('距离关门', 'Time left')}<b role="timer"></b><small>s</small>
      <span></span></div>
    <div class="finish-rail"><i></i></div>
    <table aria-label="${pick('冲线实况', 'Live timing')}"><thead><tr>
      <th>${tr('车手')}</th><th>${pick('用时', 'Time')}</th>
      <th>${pick('落后', 'Gap')}</th><th>${pick('距终点', 'To go')}</th>
    </tr></thead><tbody></tbody></table>
    <button type="button" id="skip-finish" aria-keyshortcuts="Enter">${icon('race')}${pick('跳过等待，查看结算', 'Skip to results')} <kbd>Enter</kbd></button>
  </div>
  <div class="finish-caption"><em></em><b></b><span></span></div>`
  const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
    root.querySelector(selector) as T
  const card = get('.finish-card')
  const button = get<HTMLButtonElement>('button')
  const hint = get('kbd')
  button.onclick = skip
  const counter = get('.finish-clock b')
  const total = get('.finish-clock span')
  const rail = get('.finish-rail i')
  const body = get<HTMLTableSectionElement>('tbody')
  const label = get('.finish-caption em')
  const driver = get('.finish-caption b')
  const focus = get('.finish-caption span')
  let last: Race | undefined
  let refresh = 0
  let finished = 0
  function reset() {
    delete document.body.dataset.finish
    root.hidden = true
    last = undefined
  }
  function update(race: Race, feed: Broadcast) {
    const closed = race.phase === 'finished'
    const side = closed ? 'closed' : feed.pane === undefined ? 'full' : feed.pane ? 'right' : 'left'
    const fresh = last !== race || document.body.dataset.finish !== side
    if (fresh) {
      last = race
      document.body.dataset.finish = side
      button.hidden = feed.pane !== undefined
      root.hidden = closed
      body.innerHTML = '<tr><th></th><td></td><td></td><td></td></tr>'.repeat(race.cars.length)
    }
    if (closed) return
    const count = race.cars.reduce((n, car) => n + Number(car.finish !== null), 0)
    if (!fresh && count === finished && race.elapsed < refresh) return
    refresh = race.elapsed + 0.06
    finished = count
    if (!button.hidden) {
      const pad = document.body.hasAttribute('data-gamepad')
      const key = pad
        ? document.querySelector('.player[data-input="pad"][data-calibrated]')
          ? tr('确认')
          : 'A'
        : 'Enter'
      if (hint.textContent !== key) hint.textContent = key
    }
    const remaining = Math.max(0, finishDeadline(race) - race.elapsed)
    counter.textContent = (Math.ceil(remaining * 10) / 10).toFixed(1)
    rail.style.transform = `scaleX(${remaining / grace})`
    card.classList.toggle('urgent', remaining <= 5)
    const ranked = standings(race)
    total.textContent = `${count}/${ranked.length} ${pick('已完赛', 'finished')}`
    ranked.forEach((car, i) => {
      const row = body.rows[i]
      const done = car.finish !== null
      const id = String(car.id)
      if (row.dataset.driver !== id) {
        row.dataset.driver = id
        row.style.setProperty('--team', teams[car.id].color)
        row.cells[0].innerHTML = `<b>${i + 1}</b>${driverName(race, car)}<span>${car.spec.short}</span>`
      }
      row.classList.toggle('in', done)
      row.classList.toggle('on-air', feed.driver === car.id)
      const values = [
        formatTime(car.finish ?? race.elapsed),
        i === 0 ? '—' : gapLabel(race, ranked[0], car),
        done ? pick('完赛', 'FIN') : distanceLeft(race, car),
      ]
      values.forEach((text, j) => {
        const cell = row.cells[j + 1]
        if (cell.textContent !== text) cell.textContent = text
      })
    })
    const car = race.cars[feed.driver]
    label.textContent = feed.film ? pick('冲线', 'FINISH') : pick('直播', 'LIVE')
    driver.textContent = `${driverName(race, car)} · ${car.spec.short}`
    focus.textContent = feed.film
      ? feed.film.rate
        ? `${feed.film.rate.toFixed(1)}×`
        : ''
      : `${Math.round(car.speed * 3.6)} km/h`
  }
  return { update, reset, card }
}
