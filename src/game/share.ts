import { type Circuit, circuitFor, circuits } from './circuit.ts'
import { cityOptions } from './city-options.ts'
import type { Race } from './race.ts'
import { timeNames, weatherNames } from './setup.ts'
import { difficulties, type Rules } from './vehicles.ts'

// A copied link never inherits a local file path, preview host or query string.
const site = 'https://maizhibin.github.io/ApexDuel/'
const prefix = '#race/1/'
export type SharedRace = {
  circuit: Circuit
  laps: number
  rules: Pick<Rules, 'mode' | 'weather' | 'time'> &
    Partial<Pick<Rules, 'opponents' | 'duelOpponents' | 'difficulty' | 'city'>>
}

function option<T extends object>(values: T, key: string): key is keyof T & string {
  return Object.hasOwn(values, key)
}

export function readShare(hash: string): SharedRace | undefined {
  if (hash.length > 256 || !hash.startsWith(prefix)) return
  const fields = hash.slice(prefix.length).split('/')
  const [id, direction, weather, time, mode, laps, count, difficulty] = fields
  // Use the garage's stable circuit name, never the current picker position.
  let name: string
  try {
    name = decodeURIComponent(id)
  } catch {
    return
  }
  const route = circuits.find((c) => c.name === name)
  if (!route || (direction !== 'forward' && direction !== 'reverse')) return
  if (!option(weatherNames, weather) || !option(timeNames, time)) return
  if (mode !== 'solo' && mode !== 'duel' && mode !== 'trial') return
  if (laps !== '1' && laps !== '3' && laps !== '5') return
  const rules: SharedRace['rules'] = { mode, weather, time }
  if (route.series === 'city' && mode !== 'trial') {
    const city = cityOptions(fields.at(-2), fields.at(-1))
    if (!city) return
    rules.city = city
    fields.splice(-2)
    if (city.tour) {
      if (fields.length !== 6 || laps !== '1') return
      return { circuit: circuitFor(route.index, direction === 'reverse'), laps: 1, rules }
    }
  }
  if (mode === 'trial') {
    if (fields.length !== 6 || laps !== '1') return
  } else if (mode === 'duel' && count === '0') {
    if (fields.length !== 7) return
    rules.duelOpponents = 0
  } else {
    if (fields.length !== 8 || !option(difficulties, difficulty)) return
    rules.difficulty = difficulty
    if (mode === 'solo') {
      if (count !== '1' && count !== '3' && count !== '5') return
      rules.opponents = Number(count) as Rules['opponents']
    } else {
      if (count !== '2' && count !== '4') return
      rules.duelOpponents = Number(count) as Rules['duelOpponents']
    }
  }
  return { circuit: circuitFor(route.index, direction === 'reverse'), laps: Number(laps), rules }
}

// Only read the current choices. Guide, ghost, cars, records and controls
// belong to each device, even if a future settings form gains more fields.
export function shareLink(mode: Rules['mode'], form: FormData) {
  const route = circuits.find((c) => String(c.index) === form.get('layout'))
  if (!route) return
  const city =
    route.series === 'city' && mode !== 'trial'
      ? cityOptions(form.get('city-mode') ?? 'race', form.get('traffic') ?? 'normal')
      : undefined
  const fields = [
    encodeURIComponent(route.name),
    form.get('direction'),
    form.get('weather'),
    form.get('time'),
    mode,
    mode === 'trial' || city?.tour ? '1' : form.get('laps'),
  ]
  if (mode !== 'trial' && !city?.tour) {
    const count = form.get('opponents')
    fields.push(count)
    if (count !== '0') fields.push(form.get('difficulty'))
  }
  if (city) fields.push(city.tour ? 'tour' : 'race', city.traffic)
  const hash = prefix + fields.join('/')
  if (readShare(hash)) return site + hash
}

export function sharedGrid(local: Pick<Race, 'rules' | 'raceLaps'>, share: SharedRace) {
  return {
    circuit: share.circuit,
    laps: share.rules.mode === 'trial' || share.rules.city?.tour ? local.raceLaps : share.laps,
    rules: { ...local.rules, ...share.rules },
  }
}
