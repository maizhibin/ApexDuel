import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Player } from '../src/game/race.ts'
import { factory } from '../src/game/setup.ts'
import { garage } from '../src/game/vehicles.ts'
import { type Preset, presetBook } from '../src/ui/preset-book.ts'

function memory() {
  const rows = new Map<string, string>()
  return {
    rows,
    getItem: (id: string) => rows.get(id) ?? null,
    setItem: (id: string, raw: string) => {
      rows.set(id, raw)
    },
    removeItem: (id: string) => {
      rows.delete(id)
    },
  }
}
function preset(raceNumber = 71): Preset {
  return {
    vehicle: 'orion',
    setup: {
      ...factory(),
      tyre: 'wet',
      lamps: 'on',
      abs: false,
      tcs: false,
      manual: true,
      minimum: 84,
      maximum: 232,
      lock: 36,
      paint: 3,
      pattern: 5,
      primaryColor: '#1234ab',
      accentColor: '#abcdef',
      raceNumber,
    },
  }
}

test('per-driver slots survive reloads and respect other tabs without touching race settings', () => {
  const store = memory()
  store.rows.set('apex.garage.v1', 'current race')
  const first = presetBook(store)
  const second = presetBook(store)
  for (const p of [0, 1] as const) {
    for (let slot = 0; slot < 3; slot++) {
      const car = preset(10 * p + slot + 1)
      assert.equal(first.save(p, slot, car), true)
      assert.equal(first.transient(p, 'orion', slot), false)
      car.setup.raceNumber = 99
    }
  }
  assert.equal(store.rows.size, 7)
  for (const p of [0, 1] as const)
    for (let slot = 0; slot < 3; slot++)
      assert.deepEqual(second.get(p, 'orion', slot), preset(10 * p + slot + 1))
  assert.equal(second.save(1, 2, preset(42)), true)
  assert.deepEqual(first.get(1, 'orion', 2), preset(42))
  assert.equal(first.remove(0, 'orion', 2), true)
  assert.equal(second.get(0, 'orion', 2), undefined)
  assert.deepEqual(presetBook(store).get(1, 'orion', 2), preset(42))
  assert.equal(store.rows.get('apex.garage.v1'), 'current race')
})

test('every model owns three slots per driver and deletion never crosses a model boundary', () => {
  const store = memory()
  const book = presetBook(store)
  for (const id of [0, 1] as const)
    for (const [n, vehicle] of garage.entries())
      for (let slot = 0; slot < 3; slot++) {
        const look = preset(n * 3 + slot + 1)
        look.vehicle = vehicle
        look.setup.paint = id
        assert.equal(book.save(id, slot, look), true)
      }
  assert.equal(store.rows.size, garage.length * 6)
  const next = presetBook(store)
  for (const id of [0, 1] as const)
    for (const [n, vehicle] of garage.entries())
      for (let slot = 0; slot < 3; slot++) {
        const look = next.get(id, vehicle, slot)
        assert.equal(look?.vehicle, vehicle)
        assert.equal(look?.setup.paint, id)
        assert.equal(look?.setup.raceNumber, n * 3 + slot + 1)
        assert.ok(next.remove(id, vehicle, slot))
        assert.equal(book.get(id, vehicle, slot), undefined)
      }
  assert.equal(store.rows.size, 0)
})

test('the old shared slot follows only its original model and cannot resurface after deletion', () => {
  const store = memory()
  const original = JSON.stringify(preset(19))
  store.rows.set('apex.preset.v1.0.2', original)
  const book = presetBook(store)
  assert.deepEqual(book.get(0, 'orion', 2), preset(19))
  assert.equal(book.get(0, 'm4', 2), undefined)
  assert.equal(book.get(1, 'orion', 2), undefined)
  assert.equal(store.rows.size, 1)
  assert.ok(book.save(0, 2, { ...preset(21), vehicle: 'm4' }))
  assert.deepEqual(book.get(0, 'orion', 2), preset(19))
  assert.ok(book.save(0, 2, preset(32)))
  assert.equal(book.get(0, 'orion', 2)?.setup.raceNumber, 32)
  assert.ok(book.remove(0, 'orion', 2))
  assert.equal(presetBook(store).get(0, 'orion', 2), undefined)
  assert.equal(presetBook(store).get(0, 'm4', 2)?.setup.raceNumber, 21)
  assert.equal(store.rows.get('apex.preset.v1.0.2'), original)
  store.rows.set('apex.preset.v2.0.m4.2', original)
  assert.equal(book.get(0, 'm4', 2), undefined)
})

test('a blocked storage getter still allows independent edits and deletions for this page', () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    const book = presetBook()
    const draft = preset()
    assert.equal(book.get(0, 'orion', 1), undefined)
    assert.equal(book.save(0, 1, draft), false)
    draft.vehicle = 'm4'
    draft.setup.lock = 21
    const recalled = book.get(0, 'orion', 1)
    assert.deepEqual(recalled, preset())
    recalled.setup.raceNumber = 2
    assert.deepEqual(book.get(0, 'orion', 1), preset())
    assert.equal(book.transient(0, 'orion', 1), true)
    assert.equal(book.transient(1, 'orion', 1), false)
    assert.equal(book.remove(0, 'orion', 1), false)
    assert.equal(book.get(0, 'orion', 1), undefined)
    assert.equal(book.transient(0, 'orion', 1), true)
  } finally {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('failed writes and removals shadow the disk only in this tab until the same slot succeeds', () => {
  const store = memory()
  const book = presetBook(store)
  const other = presetBook(store)
  book.save(1, 0, preset(1))
  book.save(1, 1, preset(2))
  const { setItem, removeItem, getItem } = store
  store.setItem = store.removeItem = () => {
    throw new DOMException('full', 'QuotaExceededError')
  }
  assert.equal(book.save(1, 0, preset(3)), false)
  assert.equal(book.remove(1, 'orion', 1), false)
  assert.deepEqual(other.get(1, 'orion', 0), preset(1))
  assert.deepEqual(other.get(1, 'orion', 1), preset(2))
  assert.deepEqual(book.get(1, 'orion', 0), preset(3))
  assert.equal(book.get(1, 'orion', 1), undefined)
  Object.assign(store, { setItem, removeItem })
  assert.equal(book.save(1, 0, preset(4)), true)
  assert.equal(book.transient(1, 'orion', 0), false)
  assert.equal(book.transient(1, 'orion', 1), true)
  assert.deepEqual(other.get(1, 'orion', 0), preset(4))
  assert.equal(book.remove(1, 'orion', 1), true)
  assert.equal(book.transient(1, 'orion', 1), false)
  assert.equal(other.get(1, 'orion', 1), undefined)
  store.getItem = () => {
    throw new Error('permission revoked')
  }
  assert.deepEqual(book.get(1, 'orion', 0), preset(4))
  assert.equal(book.save(1, 0, preset(5)), false)
  assert.deepEqual(book.get(1, 'orion', 0), preset(5))
  store.getItem = getItem
  assert.deepEqual(other.get(1, 'orion', 0), preset(4))
  assert.deepEqual(book.get(1, 'orion', 0), preset(5))
})

test('invalid addresses and malformed slots cannot overwrite a usable preset or a sibling', () => {
  const store = memory()
  const book = presetBook(store)
  for (const slot of [-1, 0.5, 3, NaN, Infinity]) {
    assert.equal(book.save(0, slot, preset()), false)
    assert.equal(book.remove(0, 'orion', slot), false)
    assert.equal(book.get(0, 'orion', slot), undefined)
    assert.equal(book.transient(0, 'orion', slot), false)
  }
  assert.equal(book.save(2 as Player, 0, preset()), false)
  assert.equal(store.rows.size, 0)
  book.save(0, 0, preset())
  const [id] = store.rows.keys()
  book.save(0, 1, preset(9))
  for (const bad of [
    { vehicle: '__proto__' },
    { vehicle: 'constructor' },
    { vehicle: ['m4'] },
    { setup: null },
    { setup: { ...factory(), tyre: 'toString' } },
    { setup: { ...factory(), lamps: 'bad' } },
    { setup: { ...factory(), minimum: '12' } },
    { setup: { ...factory(), maximum: Infinity } },
    { setup: { ...factory(), lock: NaN } },
  ])
    assert.equal(book.save(0, 0, { ...preset(), ...bad } as Preset), false)
  assert.deepEqual(book.get(0, 'orion', 0), preset())
  for (const raw of ['{', 'null', '[]', '{}', '{"vehicle":"m4"}', '{"vehicle":"r8","setup":false}']) {
    store.rows.set(id, raw)
    assert.equal(book.get(0, 'orion', 0), undefined)
    assert.equal(store.rows.get(id), raw)
    assert.deepEqual(book.get(0, 'orion', 1), preset(9))
  }
})

test('garage limits, aids and custom livery are sanitized without retaining extra fields', () => {
  const store = memory()
  const book = presetBook(store)
  for (const vehicle of garage) {
    assert.equal(book.save(1, 1, { vehicle, setup: factory() }), true)
    assert.equal(book.get(1, vehicle, 1)?.vehicle, vehicle)
    assert.equal(book.get(1, vehicle, 1)?.setup.maximum, 0)
  }
  store.rows.set(
    'apex.preset.v2.1.formula.1',
    JSON.stringify({
      vehicle: 'formula',
      record: 'not a preset',
      setup: {
        ...factory(),
        abs: 0,
        tcs: 'false',
        manual: 1,
        lock: 999,
        maximum: -1,
        minimum: 999,
        paint: 999,
        pattern: -2,
        raceNumber: 100,
        primaryColor: 'url(bad)',
        accentColor: '#Aa310D',
        constructor: 'garbage',
        extra: 'ignored',
      },
    }),
  )
  assert.deepEqual(book.get(1, 'formula', 1), {
    vehicle: 'formula',
    setup: {
      ...factory(),
      lock: 40,
      maximum: 80,
      minimum: 75,
      paint: 1,
      pattern: 0,
      accentColor: '#aa310d',
    },
  })
})
