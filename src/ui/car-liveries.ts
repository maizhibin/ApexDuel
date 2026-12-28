import { type LiveryOptions, readLivery } from '../game/livery.ts'
import type { Player } from '../game/race.ts'
import type { Setup } from '../game/setup.ts'
import { garage, type Model } from '../game/vehicles.ts'

// Each pair is a paint and pattern from the stable lists in game/livery.
// P1 and P2 start from different looks when they pick the same model.
type Scheme = readonly [paint: number, pattern: number]
const schemes: Record<Model, [Scheme, Scheme, Scheme]> = {
  m4: [
    [0, 0],
    [1, 2],
    [2, 1],
  ],
  amg: [
    [11, 2],
    [8, 1],
    [7, 4],
  ],
  huracan: [
    [3, 2],
    [1, 0],
    [5, 4],
  ],
  gt3r: [
    [2, 1],
    [10, 3],
    [6, 2],
  ],
  formula: [
    [0, 2],
    [7, 1],
    [8, 4],
  ],
  f296: [
    [0, 1],
    [6, 2],
    [2, 3],
  ],
  m720: [
    [4, 2],
    [5, 4],
    [7, 0],
  ],
  r8: [
    [11, 1],
    [0, 3],
    [1, 2],
  ],
  gtr: [
    [2, 2],
    [1, 1],
    [7, 3],
  ],
  c8: [
    [6, 2],
    [11, 4],
    [0, 1],
  ],
  vantage: [
    [10, 1],
    [3, 2],
    [7, 5],
  ],
  mustang: [
    [1, 1],
    [2, 3],
    [4, 4],
  ],
  rcf: [
    [7, 2],
    [11, 1],
    [9, 4],
  ],
  lyra: [
    [5, 4],
    [8, 3],
    [6, 5],
  ],
  vela: [
    [8, 2],
    [9, 1],
    [11, 4],
  ],
  orion: [
    [7, 4],
    [4, 2],
    [10, 1],
  ],
  nova: [
    [9, 4],
    [1, 0],
    [2, 2],
  ],
}

export function modelScheme(model: Model, index: number) {
  const [paint, pattern] = schemes[model][index]
  return { paint, pattern }
}

export type CarLiveries = {
  global: boolean
  cars: Partial<Record<Model, LiveryOptions>>
}

// The active setup still carries the appearance used by the renderer. In
// global mode it acts as an overlay, leaving every model's own finish intact.
export function readCarLiveries(
  id: Player,
  model: Model,
  active: Setup,
  saved?: CarLiveries,
): CarLiveries {
  const cars: CarLiveries['cars'] = {}
  for (const key of garage) {
    const value = saved?.cars?.[key]
    if (value && typeof value === 'object' && !Array.isArray(value)) cars[key] = readLivery(id, value)
  }
  const global = saved?.global === true
  // A legacy save identifies just one model per driver.
  if (!global) cars[model] = readLivery(id, active)
  return { global, cars }
}

export function rememberLivery(
  book: CarLiveries,
  id: Player,
  model: Model,
  setup: Setup,
  global: boolean,
) {
  book.global = global
  if (!global) book.cars[model] = readLivery(id, setup)
}

// Missing optional colours and numbers have to clear overrides on the old car.
export function withLivery(id: Player, setup: Setup, look: LiveryOptions): Setup {
  const next = { ...setup }
  delete next.primaryColor
  delete next.accentColor
  delete next.raceNumber
  return { ...next, ...readLivery(id, look) }
}

export function forModel(book: CarLiveries, id: Player, model: Model, setup: Setup) {
  return book.global ? { ...setup } : withLivery(id, setup, book.cars[model] ?? modelScheme(model, id))
}

// Edits can be previewed on multiple models without writing any of them.
// Confirm commits only the selected model or the driver's global look.
export function liveryDraft(book: CarLiveries, id: Player, initial: Model) {
  const draft = { global: book.global, cars: { ...book.cars } }
  let model = initial
  function change(next: Model, setup: Setup, global = draft.global) {
    if (!draft.global) draft.cars[model] = readLivery(id, setup)
    draft.global = global
    model = next
    return forModel(draft, id, model, setup)
  }
  return {
    get global() {
      return draft.global
    },
    switchCar: (next: Model, setup: Setup) => change(next, setup),
    toggle: (setup: Setup) => change(model, setup, !draft.global),
  }
}
