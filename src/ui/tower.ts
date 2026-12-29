import { gapToLeader } from '../game/gaps.ts'
import { type Car, driverName, formatTime, type Race } from '../game/race.ts'
import { teams } from '../game/vehicles.ts'
import { pick, tr } from '../i18n.ts'

// Use the same photo-finish tolerance as both drivers' position labels.
// Once either car crosses the line, the recorded finish takes precedence.
export function duelTied(race: Race) {
  if (race.humans !== 2 || race.cars.length !== 2) return false
  const [a, b] = race.cars
  return a.finish === null && b.finish === null && Math.abs(a.distance - b.distance) < 0.08
}

export function gapLabel(race: Race, leader: Car, car: Car) {
  if (leader === car) return leader.finish === null ? pick('领先', 'LEADER') : formatTime(leader.finish)
  const { unit, value } = gapToLeader(race, leader, car)
  if (unit === 'lap') return `+${value}${pick('圈', value > 1 ? ' laps' : ' lap')}`
  // No same-point passage exists for a driver who hasn't reached the
  // leader's start. Once the leader is in, show a lower bound in seconds.
  if (unit === 'm' && leader.finish !== null)
    return `>${(Math.floor(10 * (race.elapsed - leader.finish)) / 10).toFixed(1)}s`
  if (unit === 'm') return `+${value.toFixed(value < 10 ? 1 : 0)}m`
  const decimals = car.finish !== null ? 3 : value < 9.995 ? 2 : value < 99.95 ? 1 : 0
  return `+${value.toFixed(decimals)}s`
}

function row(race: Race, car: Car) {
  const node = document.createElement('div')
  node.setAttribute('role', 'listitem')
  node.dataset.driver = String(car.id)
  node.style.setProperty('--team', teams[car.id].color)
  node.classList.toggle('human', car.id < race.humans)
  const place = document.createElement('b')
  const driver = document.createElement('span')
  const model = document.createElement('strong')
  const gap = document.createElement('em')
  driver.textContent = driverName(race, car)
  model.textContent = car.spec.short
  node.append(place, driver, model, gap)
  return { node, place, gap, rank: -1, finish: car.finish }
}

// Split screens share one tower above the map. Reuse the same nodes when
// cars trade places and refresh only changed digits on the simulation clock.
export function timingTower(order: HTMLElement) {
  order.setAttribute('role', 'list')
  order.setAttribute('aria-label', pick('实时排名 · 与领跑车的差距', 'Race order · Gap to leader'))
  let last: Race | undefined
  let rows: ReturnType<typeof row>[] = []
  let refresh = 0
  return (race: Race, ranked: Car[]) => {
    const visible = race.phase === 'racing' && !!race.gaps
    if (order.hidden === visible) order.hidden = !visible
    if (last !== race) {
      order.replaceChildren()
      rows = race.gaps ? race.cars.map((car) => row(race, car)) : []
      order.style.setProperty('--pairs', String(Math.ceil(rows.length / 2)))
      last = race
    }
    if (!visible) return
    order.classList.toggle('closing', race.firstFinish !== null)
    const tied = duelTied(race)
    const drivers = tied ? race.cars : ranked
    let changed = false
    for (let i = 0; i < drivers.length; i++) {
      const car = drivers[i]
      const item = rows[car.id]
      const rank = tied ? 0 : i
      if (item.rank !== rank) {
        item.rank = rank
        item.place.textContent = String(rank + 1)
        changed = true
      }
      if (item.finish !== car.finish) {
        item.finish = car.finish
        refresh = 0
      }
    }
    if (changed) order.replaceChildren(...drivers.map((car) => rows[car.id].node))
    if (!changed && race.elapsed < refresh) return
    refresh = race.elapsed + 0.1
    for (const car of drivers) {
      const label = tied ? tr('并列') : gapLabel(race, ranked[0], car)
      const { gap } = rows[car.id]
      if (gap.textContent !== label) gap.textContent = label
    }
  }
}
