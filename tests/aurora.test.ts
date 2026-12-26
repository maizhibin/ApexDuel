import assert from 'node:assert/strict'
import { test } from 'node:test'
import { barrier, circuitFor, circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { beaconSites } from '../src/render/fjord.ts'
import { venueLayout } from '../src/render/grounds.ts'

test('Aurora Bay leaves the coast, climbs two summits and descends to a level grid', () => {
  const route = circuits[11]
  assert.equal(route.name, '极光冰湾赛道')
  assert.equal(route.series, 'original')
  assert.equal(route.theme, 'fjord')
  assert.equal(route.length, 4390)
  assert.equal(route.heightAt(2480), 78)
  assert.equal(route.heightAt(2730), 70)
  assert.equal(route.heightAt(2930), 74)
  assert.ok(route.at(2100).grade > 0.09)
  assert.ok(route.at(3230).grade < -0.09)
  for (const [x, z] of [
    [-100, -250],
    [164, -763],
    [983, -46],
    [80, 698],
  ])
    assert.ok(route.groundAt(x, z) < -1.4)
  for (const reverse of [false, true]) {
    const c = circuitFor(11, reverse)
    const layout = venueLayout(c)
    for (const [x, z] of beaconSites) {
      assert.ok(layout.canBuild(x, z, 7))
      const base = route.groundAt(x, z)
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * k) / 8
        const y = route.groundAt(x + 6.8 * Math.cos(a), z + 6.8 * Math.sin(a))
        assert.ok(y > base - 8 && y < base + 3)
      }
    }
    for (let s = -180; s <= 180; s++) {
      const p = c.at(s)
      assert.ok(Math.abs(p.x) < 0.001 && Math.abs(p.z + s) < 0.001)
    }
  }
})

test('Aurora Bay night races lap parked humans on the dry, wet and snowy descent in either direction', () => {
  const idle = [idleControls(), idleControls()] as const
  for (const reverse of [false, true]) {
    for (const weather of ['clear', 'rain', 'snow', 'showers'] as const) {
      const r = makeRace(circuitFor(11, reverse), 1, {
        ...defaults,
        mode: weather === 'rain' || weather === 'snow' ? 'duel' : 'solo',
        opponents: 1,
        duelOpponents: 2,
        vehicles: ['nova', 'formula'],
        time: 'night',
        weather,
      })
      r.phase = 'racing'
      const cars = r.cars.slice(r.humans)
      while (r.elapsed < 270 && cars.some((c) => c.finish === null)) {
        stepRace(r, idle)
        for (const car of cars) assert.ok(Math.abs(car.offset) < barrier && Number.isFinite(car.speed))
      }
      for (const car of cars) {
        assert.notEqual(car.finish, null)
        assert.deepEqual(car.lapTimes, [car.finish])
      }
    }
  }
})
