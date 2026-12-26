import { tr } from '../i18n.ts'
import { circuitFor, circuits } from './circuit.ts'
import { type Race, standings } from './race.ts'
import type { TimeOfDay, Weather } from './setup.ts'
import {
  type Difficulty,
  difficulties,
  type Model,
  type Rules,
  startingField,
  vehicles,
} from './vehicles.ts'

export type CupMode = 'solo' | 'duel'
const event = (route: number, weather: Weather, time: TimeOfDay, reversed = false) => ({
  route,
  weather,
  time,
  reversed,
})
export const calendar = {
  rookie: {
    title: tr('新秀杯'),
    sub: 'SPRINT',
    stages: [event(1, 'clear', 'day'), event(0, 'clear', 'dusk'), event(2, 'clear', 'day', true)],
  },
  alpine: {
    title: tr('山海杯'),
    sub: 'SCENIC',
    stages: [event(8, 'clear', 'day'), event(9, 'clear', 'dusk', true), event(10, 'showers', 'day')],
  },
  world: {
    title: tr('大奖赛'),
    sub: 'GRAND PRIX',
    stages: [event(6, 'clear', 'day'), event(5, 'rain', 'night'), event(3, 'clear', 'dusk')],
  },
  extreme: {
    title: tr('极境杯'),
    sub: 'ENDURANCE',
    stages: [
      event(4, 'showers', 'night', true),
      event(10, 'snow', 'day', true),
      event(7, 'clear', 'dusk'),
    ],
  },
}
export type Series = keyof typeof calendar
export const allCups = Object.keys(calendar) as Series[]
export type CupChoice = { id: Series; mode: CupMode; difficulty: Difficulty }
export type Championship = CupChoice & {
  lineUp: Model[]
  rounds: number[][]
  best: number[]
}
export const awards = [10, 7, 5, 3, 2, 1]
const fieldSize = awards.length
export const finished = (cup: Championship) => cup.rounds.length === calendar[cup.id].stages.length
export const distanceKm = (id: Series) =>
  calendar[id].stages.reduce((sum, s) => sum + circuits[s.route].length, 0) / 1000
export const humanCount = (mode: CupMode) => (mode === 'solo' ? 1 : 2)
export const driverLabel = (mode: CupMode, id: number) =>
  id < humanCount(mode) ? `P${id + 1}` : `AI ${id + 1 - humanCount(mode)}`
export const cupKey = ({ id, mode, difficulty }: CupChoice) => [id, mode, difficulty].join('.')

export function isChoice(raw: CupChoice) {
  return (
    !!raw &&
    typeof raw.id === 'string' &&
    Object.hasOwn(calendar, raw.id) &&
    (raw.mode === 'solo' || raw.mode === 'duel') &&
    typeof raw.difficulty === 'string' &&
    Object.hasOwn(difficulties, raw.difficulty)
  )
}

export function isCup(value: Championship) {
  const field = (rows: unknown[]) => Array.isArray(rows) && rows.length === fieldSize
  return (
    isChoice(value) &&
    Array.isArray(value.lineUp) &&
    field(value.lineUp) &&
    value.lineUp.every((model) => typeof model === 'string' && Object.hasOwn(vehicles, model)) &&
    Array.isArray(value.rounds) &&
    value.rounds.length <= calendar[value.id].stages.length &&
    value.rounds.every(
      (order) =>
        field(order) &&
        new Set(order).size === fieldSize &&
        order.every((index) => Number.isInteger(index) && index >= 0 && index < fieldSize),
    ) &&
    Array.isArray(value.best) &&
    (value.best.length === 0 || value.best.length === humanCount(value.mode)) &&
    value.best.every((place) => Number.isInteger(place) && place >= 1 && place <= fieldSize)
  )
}

// Freeze the grid for points continuity. Race-specific rules are never saved
// over the normal grid, and the garage can still tune tyres between events.
function fullGrid(choice: CupChoice, rules: Rules): Rules {
  return { ...rules, mode: choice.mode, difficulty: choice.difficulty, opponents: 5, duelOpponents: 4 }
}
export function enterCup(choice: CupChoice, rules: Rules, previous?: Championship): Championship {
  const { id, mode, difficulty } = choice
  return {
    id,
    mode,
    difficulty,
    lineUp: startingField(fullGrid(choice, rules)),
    rounds: [],
    best: previous?.best ?? [],
  }
}
export function stageSetup(cup: Championship, garage: Rules) {
  const stage = calendar[cup.id].stages[cup.rounds.length]
  if (!stage) throw Error('Cup already finished')
  const rules = fullGrid(cup, garage)
  rules.vehicles = [cup.lineUp[0], cup.mode === 'duel' ? cup.lineUp[1] : garage.vehicles[1]]
  rules.weather = stage.weather
  rules.time = stage.time
  return { circuit: circuitFor(stage.route, stage.reversed), laps: 1, rules }
}

// Count wins first, then runner-up finishes, etc. Equal records are decided
// by the most recent head-to-head result. The sorting never changes car IDs.
export function championshipTable(cup: Championship) {
  return cup.lineUp
    .map((model, id) => {
      const positions = cup.rounds.map((order) => order.indexOf(id))
      const points = positions.reduce((total, i) => total + awards[i], 0)
      return { id, model, points, positions }
    })
    .sort((a, b) => {
      if (a.points !== b.points) return b.points - a.points
      for (let place = 0; place < fieldSize; place++) {
        const gap =
          b.positions.filter((x) => x === place).length - a.positions.filter((x) => x === place).length
        if (gap) return gap
      }
      return (a.positions.at(-1) ?? a.id) - (b.positions.at(-1) ?? b.id)
    })
}

export function scoreRound(cup: Championship, race: Race) {
  if (
    race.phase !== 'finished' ||
    finished(cup) ||
    race.rules.mode !== cup.mode ||
    race.rules.difficulty !== cup.difficulty ||
    race.laps !== 1 ||
    race.rules.weather !== calendar[cup.id].stages[cup.rounds.length].weather ||
    race.rules.time !== calendar[cup.id].stages[cup.rounds.length].time ||
    race.circuit !== stageSetup(cup, race.rules).circuit ||
    race.cars.length !== cup.lineUp.length ||
    race.cars.some((c, i) => c.id !== i || c.model !== cup.lineUp[i])
  )
    return cup
  const order = standings(race).map((car) => car.id)
  const next = { ...cup, rounds: [...cup.rounds, order] }
  if (finished(next)) {
    const table = championshipTable(next)
    next.best = Array.from({ length: humanCount(cup.mode) }, (_, id) =>
      Math.min(table.findIndex((row) => row.id === id) + 1, cup.best[id] ?? fieldSize),
    )
  }
  return next
}
