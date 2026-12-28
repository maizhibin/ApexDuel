import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { liveryFor, paints, patterns, readLivery } from '../src/game/livery.ts'
import { factory, type TimeOfDay, timeNames } from '../src/game/setup.ts'
import { defaults, garage, type Rules } from '../src/game/vehicles.ts'
import { forModel, liveryDraft, modelScheme } from '../src/ui/car-liveries.ts'
import { loadSettings, saveSettings, settingsWriter } from '../src/ui/tuning.ts'

function withStorage(run: (store: Map<string, string>) => void) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = new Map<string, string>()
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: store.get.bind(store), setItem: store.set.bind(store) },
    })
    run(store)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
}

test('each model has three distinct stock schemes, independent of player and mechanical setup', () => {
  const all = new Set<string>()
  for (const model of garage) {
    const stock = [0, 1, 2].map((index) => modelScheme(model, index))
    assert.equal(new Set(stock.map((item) => item.paint)).size, 3, model)
    for (const item of stock) {
      assert.ok(paints[item.paint])
      assert.ok(patterns[item.pattern])
    }
    all.add(JSON.stringify(stock))
    for (const id of [0, 1] as const) {
      const setup = { ...factory(), tyre: 'wet' as const, manual: true }
      const active = forModel({ global: false, cars: {} }, id, model, {
        ...setup,
        primaryColor: '#c043ad',
        raceNumber: 77,
      })
      assert.deepEqual(active, { ...setup, ...stock[id] })
      assert.equal(liveryFor(id, active).raceNumber, id + 1)
    }
  }
  assert.equal(all.size, garage.length)
})

test('legacy livery stays with its model through switching, global mode, reload and restoration', () => {
  withStorage((store) => {
    const key = 'apex.garage.v1'
    const active = {
      ...factory(),
      paint: 9,
      pattern: 3,
      primaryColor: '#defede',
      accentColor: '#cba000',
      raceNumber: 68,
      manual: true,
    }
    const raw = JSON.stringify({ ...defaults, setup: [active, factory()] })
    store.set(key, raw)
    const restored = loadSettings()
    assert.deepEqual(restored.liveries[0], { global: false, cars: { m4: readLivery(0, active) } })
    assert.equal(store.get(key), raw)
    const write = settingsWriter()
    const switchTo = (vehicle: 'm4' | 'amg') => {
      assert.ok(write({ kind: 'vehicle', id: 0, vehicle }))
      return loadSettings().rules.setup[0]
    }
    assert.deepEqual(switchTo('amg'), { ...factory(), manual: true, ...modelScheme('amg', 0) })
    const amg = { ...factory(), paint: 6, pattern: 1, raceNumber: 39 }
    assert.ok(write({ kind: 'garage', id: 0, vehicle: 'amg', setup: amg }))
    assert.deepEqual(readLivery(0, switchTo('m4')), readLivery(0, active))
    const common = { ...factory(), paint: 3, pattern: 4, accentColor: '#aafa55', raceNumber: 99 }
    assert.ok(write({ kind: 'garage', id: 0, vehicle: 'm4', setup: common, global: true }))
    assert.deepEqual(switchTo('amg'), common)
    assert.ok(write({ kind: 'vehicle', id: 1, vehicle: 'amg' }))
    const shared = loadSettings()
    assert.deepEqual(shared.rules.setup[1], { ...factory(), ...modelScheme('amg', 1) })
    assert.deepEqual(shared.liveries[0].cars, { m4: readLivery(0, active), amg: readLivery(0, amg) })
    const draft = liveryDraft(shared.liveries[0], 0, 'amg')
    assert.equal(draft.global, true)
    const back = draft.toggle(shared.rules.setup[0])
    assert.deepEqual(back, amg)
    assert.ok(write({ kind: 'garage', id: 0, vehicle: 'amg', setup: back, global: draft.global }))
    assert.deepEqual(readLivery(0, switchTo('m4')), readLivery(0, active))
    assert.deepEqual(switchTo('amg'), amg)
    assert.equal(loadSettings().liveries[0].global, false)
  })
})

test('temporary storage failure preserves both model changes and retries in order over another tab', () => {
  withStorage(() => {
    const writer = settingsWriter()
    const save = localStorage.setItem
    localStorage.setItem = () => {
      throw new Error('full')
    }
    const red = { ...factory(), paint: 0, pattern: 4, raceNumber: 45 }
    const blue = { ...factory(), paint: 1, pattern: 2, raceNumber: 72 }
    assert.equal(writer({ kind: 'garage', id: 0, vehicle: 'amg', setup: red }), false)
    assert.equal(writer({ kind: 'garage', id: 0, vehicle: 'm4', setup: blue }), false)
    assert.equal(writer({ kind: 'vehicle', id: 0, vehicle: 'amg' }), false)
    localStorage.setItem = save
    const other = settingsWriter()
    assert.ok(other({ kind: 'garage', id: 0, vehicle: 'r8', setup: { ...factory(), raceNumber: 24 } }))
    assert.ok(writer({ kind: 'lights', id: 0, lamps: 'on' }))
    const state = loadSettings()
    assert.equal(state.liveries[0].cars.r8?.raceNumber, 24)
    assert.deepEqual(state.liveries[0].cars.m4, readLivery(0, blue))
    assert.deepEqual(state.rules.setup[0], { ...red, lamps: 'on' })
  })
})

test('draft paints, switching and global previews cannot mutate saved cars before confirmation', () => {
  withStorage(() => {
    const write = settingsWriter()
    const local = { ...factory(), paint: 1, pattern: 3, primaryColor: '#1222ff', raceNumber: 35 }
    write({ kind: 'garage', id: 0, vehicle: 'amg', setup: local })
    const book = loadSettings().liveries[0]
    const draft = liveryDraft(book, 0, 'amg')
    const edited = { ...local, raceNumber: 61 }
    const stock = draft.switchCar('r8', edited)
    assert.deepEqual(readLivery(0, stock), modelScheme('r8', 0))
    const global = draft.toggle(stock)
    assert.deepEqual(draft.switchCar('amg', global), stock)
    assert.deepEqual(draft.toggle(global), edited)
    assert.deepEqual(book, loadSettings().liveries[0])
    assert.deepEqual(loadSettings().rules.setup[0], local)
  })
})

test('writers update separate cars, lights and modes without rolling back another tab', () => {
  withStorage(() => {
    const a = settingsWriter()
    const b = settingsWriter()
    const grid = loadSettings()
    grid.circuit = circuitFor(1, true)
    grid.laps = 5
    grid.rules.mode = 'solo'
    grid.rules.difficulty = 'hard'
    grid.rules.opponents = 5
    const setup = { ...factory(), raceNumber: 84, manual: true, primaryColor: '#12abdf' }
    assert.equal(a({ kind: 'garage', id: 0, vehicle: 'orion', setup }), true)
    assert.equal(b({ kind: 'event', grid }), true)
    a({ kind: 'garage', id: 1, vehicle: 'nova', setup: { ...factory(), abs: false } })
    b({ kind: 'lights', id: 0, lamps: 'on' })
    a({ kind: 'mode', mode: 'duel' })
    const stored = loadSettings()
    assert.equal(stored.circuit, grid.circuit)
    assert.equal(stored.laps, 5)
    assert.equal(stored.rules.mode, 'duel')
    assert.equal(stored.rules.opponents, 5)
    assert.equal(stored.rules.difficulty, 'hard')
    assert.deepEqual(stored.rules.vehicles, ['orion', 'nova'])
    assert.equal(stored.rules.setup[1].abs, false)
    assert.equal(stored.rules.setup[0].lamps, 'on')
    assert.equal(stored.rules.setup[0].manual, true)
    assert.equal(stored.rules.setup[0].raceNumber, 84)
    assert.equal(stored.rules.setup[0].primaryColor, '#12abdf')
    assert.equal(defaults.vehicles[0], 'm4')
    assert.equal(defaults.setup[0].lamps, 'auto')
  })
})

test('the track page changes only the route and direction, even after a failed save', () => {
  withStorage(() => {
    const writer = settingsWriter()
    const write = localStorage.setItem
    localStorage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
    assert.equal(writer({ kind: 'layout', circuit: circuitFor(1, false) }), false)
    localStorage.setItem = write
    const other = loadSettings()
    other.laps = 5
    other.rules.mode = 'solo'
    other.rules.weather = 'snow'
    other.rules.time = 'night'
    other.rules.vehicles[1] = 'formula'
    assert.equal(saveSettings(other), true)
    const before = loadSettings()
    const updated = circuitFor(2, true)
    assert.equal(writer({ kind: 'layout', circuit: updated }), true)
    const stored = loadSettings()
    assert.equal(stored.circuit, updated)
    assert.equal(stored.laps, before.laps)
    assert.deepEqual(stored.rules, before.rules)
  })
})

test('confirming a trial keeps hidden race options and an unopposed duel keeps difficulty', () => {
  withStorage(() => {
    const writer = settingsWriter()
    const grid = loadSettings()
    const stale = loadSettings()
    saveSettings({
      ...grid,
      laps: 5,
      rules: { ...grid.rules, difficulty: 'easy', opponents: 5, duelOpponents: 4 },
    })
    stale.rules.mode = 'trial'
    stale.circuit = circuitFor(2, true)
    writer({ kind: 'event', grid: stale })
    assert.equal(loadSettings().laps, 5)
    assert.equal(loadSettings().rules.duelOpponents, 4)
    stale.rules.mode = 'duel'
    writer({ kind: 'event', grid: stale })
    const value = loadSettings()
    assert.equal(value.circuit, stale.circuit)
    assert.equal(value.rules.difficulty, 'easy')
    assert.equal(value.rules.opponents, 5)
    assert.equal(value.rules.duelOpponents, 0)
    assert.equal(value.laps, 3)
  })
})

test('a transient storage failure retains pending changes and honors a newer lamp setting on retry', () => {
  withStorage(() => {
    const writer = settingsWriter()
    const grid = loadSettings()
    grid.circuit = circuitFor(2, true)
    grid.rules.duelOpponents = 4
    grid.laps = 5
    const write = localStorage.setItem
    localStorage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
    assert.equal(writer({ kind: 'event', grid }), false)
    const trial = loadSettings()
    trial.rules.mode = 'trial'
    trial.circuit = circuitFor(3, false)
    writer({ kind: 'event', grid: trial })
    writer({ kind: 'lights', id: 1, lamps: 'off' })
    writer({ kind: 'garage', id: 1, vehicle: 'nova', setup: factory() })
    writer({ kind: 'lights', id: 1, lamps: 'on' })
    localStorage.setItem = write
    settingsWriter()({ kind: 'garage', id: 0, vehicle: 'amg', setup: factory() })
    assert.equal(writer({ kind: 'mode', mode: 'solo' }), true)
    const value = loadSettings()
    assert.equal(value.circuit, trial.circuit)
    assert.equal(value.rules.duelOpponents, 4)
    assert.equal(value.laps, 5)
    assert.equal(value.rules.mode, 'solo')
    assert.deepEqual(value.rules.vehicles, ['amg', 'nova'])
    assert.equal(value.rules.setup[1].lamps, 'on')
  })
})

test('a failed storage read cannot replace a previously saved track with defaults', () => {
  withStorage(() => {
    const grid = loadSettings()
    grid.circuit = circuitFor(1, true)
    saveSettings(grid)
    const get = localStorage.getItem
    localStorage.getItem = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    const writer = settingsWriter()
    assert.equal(writer({ kind: 'lights', id: 0, lamps: 'on' }), false)
    localStorage.getItem = get
    assert.equal(loadSettings().circuit, grid.circuit)
  })
})

test('grid settings round-trip every circuit, direction, time, lap count and field size', () => {
  withStorage((store) => {
    const times = Object.keys(timeNames) as TimeOfDay[]
    let i = 0
    for (const c of circuits)
      for (const reversed of [false, true])
        for (const laps of [1, 3, 5])
          for (const time of times) {
            const n = i++ % 3
            const rules: Rules = {
              ...defaults,
              mode: i % 2 === 0 ? 'solo' : 'duel',
              time,
              weather: 'showers',
              difficulty: (['normal', 'easy', 'hard'] as const)[n],
              opponents: ([1, 3, 5] as const)[n],
              duelOpponents: ([4, 0, 2] as const)[n],
            }
            const circuit = circuitFor(c.index, reversed)
            saveSettings({ circuit, laps, rules })
            const read = loadSettings()
            assert.equal(read.circuit, circuit)
            assert.equal(read.laps, laps)
            assert.deepEqual({ ...read.rules, setup: rules.setup }, rules)
            assert.ok((store.get('apex.garage.v1')?.length ?? 0) < 1000)
          }
  })
})

test('older garages and corrupt fields retain valid choices and cannot select a missing circuit', () => {
  withStorage((store) => {
    const key = 'apex.garage.v1'
    const legacy = {
      vehicles: ['gtr', 'rcf'],
      weather: 'rain',
      time: 'night',
      setup: [{ ...factory(), tyre: 'wet', minimum: 74, maximum: 146, lock: 36 }, factory()],
    }
    store.set(key, JSON.stringify(legacy))
    const read = loadSettings()
    assert.equal(read.circuit, circuits[0])
    assert.equal(read.laps, 3)
    assert.equal(read.rules.mode, 'duel')
    assert.deepEqual(read.rules.vehicles, legacy.vehicles)
    assert.equal(read.rules.setup[0].tyre, 'wet')
    assert.equal(read.rules.setup[0].minimum, 74)
    store.set(
      key,
      JSON.stringify({
        ...legacy,
        circuit: 'missing',
        reversed: true,
        laps: 0,
        mode: 'constructor',
        opponents: 900,
        duelOpponents: -2,
        difficulty: '__proto__',
        time: 'invalid',
      }),
    )
    const safe = loadSettings()
    assert.equal(safe.circuit, circuits[0])
    assert.equal(safe.laps, 3)
    assert.equal(safe.rules.difficulty, defaults.difficulty)
    assert.equal(safe.rules.opponents, defaults.opponents)
    assert.equal(safe.rules.duelOpponents, defaults.duelOpponents)
    assert.equal(safe.rules.time, 'day')
    assert.equal(safe.rules.weather, 'rain')
    assert.equal(safe.rules.setup[0].lock, 36)
    store.set(key, '{bad')
    assert.deepEqual(loadSettings().rules, defaults)
  })
})
