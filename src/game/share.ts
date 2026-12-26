import { type Circuit, circuitFor, circuits } from './circuit.ts'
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
    Partial<Pick<Rules, 'opponents' | 'duelOpponents' | 'difficulty'>>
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
  const fields = [
    encodeURIComponent(route.name),
    form.get('direction'),
    form.get('weather'),
    form.get('time'),
    mode,
    mode === 'trial' ? '1' : form.get('laps'),
  ]
  if (mode !== 'trial') {
    const count = form.get('opponents')
    fields.push(count)
    if (count !== '0') fields.push(form.get('difficulty'))
  }
  const hash = prefix + fields.join('/')
  if (readShare(hash)) return site + hash
}

export function sharedGrid(local: Pick<Race, 'rules' | 'raceLaps'>, share: SharedRace) {
  return {
    circuit: share.circuit,
    laps: share.rules.mode === 'trial' ? local.raceLaps : share.laps,
    rules: { ...local.rules, ...share.rules },
  }
}
