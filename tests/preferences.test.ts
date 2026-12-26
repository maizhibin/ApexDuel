import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { factory, type TimeOfDay, timeNames } from '../src/game/setup.ts'
import { defaults, type Rules } from '../src/game/vehicles.ts'
import { loadSettings, saveSettings } from '../src/ui/tuning.ts'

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
