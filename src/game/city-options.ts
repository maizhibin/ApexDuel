import { circuits } from './circuit.ts'
import type { TrafficDensity } from './city-traffic.ts'
import type { Rules } from './vehicles.ts'

export const trafficLevels = ['off', 'light', 'normal', 'heavy'] as const

export function cityOptions(mode: unknown, density: unknown): Rules['city'] {
  if (mode !== 'tour' && mode !== 'race') return
  if (!trafficLevels.some((value) => value === density)) return
  return { tour: mode === 'tour', traffic: density as TrafficDensity }
}

// Carry the temporary visit through a language reload. An ordinary refresh
// after the fragment has been consumed still returns to the saved circuit.
export const cityLinks = {
  solo: '#city/hangzhou',
  duel: '#city/hangzhou/duel',
  trial: '#city/hangzhou/trial',
} as const

export function visitMode(hash: string) {
  return (Object.keys(cityLinks) as Rules['mode'][]).find((mode) => cityLinks[mode] === hash)
}

export function westLakeVisit(rules: Rules, mode: Rules['mode'] = 'solo') {
  const circuit = circuits.find((c) => c.series === 'city')
  if (!circuit) throw new Error('Missing West Lake')
  const visit: Rules = {
    ...rules,
    mode,
    time: 'day',
    weather: 'clear',
    city: { tour: true, traffic: 'normal' },
  }
  return { circuit, laps: 1, rules: visit }
}
