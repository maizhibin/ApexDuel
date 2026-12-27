import { circuitFor, circuits, wrap } from './circuit.ts'
import type { SharedRace } from './share.ts'
import type { Rules } from './vehicles.ts'

const offsets = { solo: 0, duel: 4, trial: 8 }
// Five and seven are both coprime to the 26-day route cycle. A returning
// layout gets a different time of day, and sees all weather over later rounds.
const times = ['day', 'dusk', 'day', 'night', 'dusk'] as const
const skies = ['clear', 'showers', 'clear', 'rain', 'clear', 'snow', 'showers'] as const

export function dailyRace(mode: Rules['mode'], now = Date.now()): SharedRace {
  const day = Math.floor((now + 8 * 3_600_000) / 86_400_000) + offsets[mode]
  const count = circuits.length
  const slot = wrap(day, count * 2)
  const position = slot % count
  // Interleave both halves of the calendar, then invert each route on its return.
  const index = Math.floor(position / 2) + (position % 2) * Math.ceil(count / 2)
  const secondHalf = slot >= count
  const circuit = circuitFor(index, secondHalf !== (index % 2 === 1))
  const weather = skies[wrap(day, skies.length)]
  const time = times[wrap(day, times.length)]
  const rules: SharedRace['rules'] = { mode, weather, time }
  if (mode === 'trial') return { circuit, laps: 1, rules }

  if (circuit.series === 'city') rules.city = { tour: false, traffic: 'normal' }
  const field = wrap(day, 11)
  const demanding = circuit.series === 'ring' || weather === 'snow'
  const laps = demanding || circuit.length > 3600 ? 1 : 3
  const challenge = !demanding && field >= 9 && weather === 'clear' && time !== 'night'
  if (mode === 'duel') {
    rules.duelOpponents = demanding || field < 6 ? 0 : challenge ? 4 : 2
    if (!rules.duelOpponents) return { circuit, laps, rules }
  } else {
    rules.opponents = demanding || field < 3 ? 1 : challenge ? 5 : 3
  }
  const regular = field === 7 ? 'adaptive' : 'normal'
  rules.difficulty = rules.opponents === 1 ? 'easy' : challenge ? 'hard' : regular
  return { circuit, laps, rules }
}

export function readDaily(hash: string, now = Date.now()): SharedRace | undefined {
  if (hash === '#today' || hash === '#today/solo') return dailyRace('solo', now)
  if (hash === '#today/duel') return dailyRace('duel', now)
  if (hash === '#today/trial') return dailyRace('trial', now)
}
