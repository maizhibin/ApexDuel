import { tr } from '../i18n.ts'
import type { Circuit } from './circuit.ts'
import type { Weather } from './setup.ts'
import { referenceModels, referenceTimes, referenceWeather } from './trial-references.ts'
import type { Model, Rules } from './vehicles.ts'

const tiers = [
  { id: 'gold', name: tr('金牌'), percent: 112 },
  { id: 'silver', name: tr('银牌'), percent: 130 },
  { id: 'bronze', name: tr('铜牌'), percent: 160 },
] as const

export function referenceLap(circuit: Circuit, model: Model, weather: Weather) {
  const row = referenceTimes[circuit.index * 2 + Number(circuit.reversed)]
  return row[referenceModels.indexOf(model)][referenceWeather.indexOf(weather)]
}

// Targets depend on the car and conditions, never on assists, tuning or the driver's pace.
// Match formatTime and isRecord: the displayed millisecond is the decision boundary.
export function trialMedals(circuit: Circuit, rules: Rules, seconds?: number) {
  const reference = referenceLap(circuit, rules.vehicles[0], rules.weather)
  const targets = tiers.map(({ id, name, percent }) => ({
    id,
    name,
    ms: Math.round((reference * percent) / 100),
  }))
  const elapsed = seconds === undefined ? undefined : Math.round(seconds * 1000)
  const rank = elapsed === undefined ? -1 : targets.findIndex((target) => elapsed <= target.ms)
  const earned = rank < 0 ? undefined : targets[rank]
  const next =
    elapsed === undefined
      ? targets[0]
      : rank === 0
        ? undefined
        : targets[rank < 0 ? targets.length - 1 : rank - 1]
  const gap = next && elapsed !== undefined ? elapsed - next.ms : undefined
  return { targets, earned, next, gap }
}

// Live targets follow the current lap only. A tie at the displayed
// millisecond still earns the medal, just like the end-of-session report.
export function liveMedal(targets: ReturnType<typeof trialMedals>['targets'], seconds: number) {
  const now = Math.round(seconds * 1000)
  return targets.find((target) => now <= target.ms)
}
