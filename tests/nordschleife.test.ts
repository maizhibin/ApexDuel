import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeAI } from '../src/game/ai.ts'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { concreteJoint } from '../src/game/cross-section.ts'
import { drive, wallLimit } from '../src/game/dynamics.ts'
import { ringMap } from '../src/game/nordschleife.ts'
import { ringFrame } from '../src/game/nordschleife-data.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { racingLine } from '../src/game/racing-line.ts'
import { cornerSpeed, roadForces, wheelLoad } from '../src/game/road-forces.ts'
import { kerbContact } from '../src/game/sound-mix.ts'
import { trialKey } from '../src/game/trial.ts'
import { defaults, vehicles } from '../src/game/vehicles.ts'

const forward = circuits.find((c) => c.series === 'ring')
assert.ok(forward)
const reverse = circuitFor(forward.index, true)
const [east, north, datum] = ringFrame

test('T13 and landmark stations keep their grid coordinates, height and handedness', () => {
  // Rounded check points on the source route, in ETRS89 / UTM 32N and
  // metres above NHN. Do not infer them from the starting direction.
  for (const [place, d, x, y, z, turn] of [
    ['T13', 0, 354128, 5578237, 623, 0],
    ['Sabine-Schmitz-Kurve', 184, 354008, 5578374, 626, -1],
    ['Aremberg', 3864, 352049, 5580483, 534, 1],
    ['Wehrseifen', 7436, 353750, 5582474, 375, -1],
    ['Breidscheid', 8051, 354270, 5582614, 335, -1],
    ['Bergwerk', 8900, 354973, 5582970, 359, 1],
    ['Karussell', 12051, 356754, 5581910, 559, -1],
    ['Kleines Karussell', 16981, 356397, 5580353, 551, -1],
    ['Döttinger Höhe', 18500, 355970, 5579475, 550, 0],
    ['Hohenrain', 20743, 354201, 5578188, 619, 1],
  ] as const) {
    for (const c of [forward, reverse]) {
      const sign = c.reversed ? -1 : 1
      const p = c.at(d * sign)
      const [u, v] = ringMap(p)
      assert.ok(Math.hypot(east + u * sign - x, north - v * sign - y) < 1.5, place)
      assert.ok(Math.abs(p.height + datum - z) < 1, place)
      assert.ok(turn ? p.bend * turn * sign > 0.007 : Math.abs(p.bend) < 0.001, place)
    }
  }
})

test('an uncompressed Ring preserves the climbs, dips and narrow hairpins', () => {
  const road = forward.samples
  const high = road.reduce((a, b) => (a.height > b.height ? a : b))
  const low = road.reduce((a, b) => (a.height < b.height ? a : b))
  assert.ok(Math.abs(road.indexOf(high) - 120) < 5 && Math.abs(road.indexOf(low) - 8051) < 5)
  assert.ok(Math.abs(high.height - low.height - 293) < 0.25)
  assert.ok(road[4502].grade < -0.105 && road[4920].grade > 0.05)
  assert.ok(road[12866].grade > 0.15 && road[15781].grade < -0.14)
  assert.ok(1 / Math.abs(road[7436].bend) < 21)
  assert.ok(Math.abs(road[18500].bend) < 0.0001)
  assert.ok((road[4502].halfWidth ?? 10) <= 4.26 && (road[17946].halfWidth ?? 0) >= 5.95)
  for (const [i, p] of road.entries()) {
    const q = road[(i + 1) % road.length]
    assert.ok(Math.abs(Math.hypot(q.x - p.x, q.z - p.z, q.height - p.height) - 1) < 0.002)
    assert.ok(Math.abs(p.bend - q.bend) < 0.0033)
    assert.ok(Math.abs((p.bank ?? 0) - (q.bank ?? 0)) < 0.02)
  }
})

test('crests unload the tyres, compressions and concrete banking provide grip in either direction', () => {
  for (const c of [forward, reverse]) {
    const dir = c.reversed ? -1 : 1
    const crest = roadForces(c.at(15748 * dir))
    const dip = roadForces(c.at(8068 * dir))
    assert.ok(wheelLoad(crest, 40 ** 2) < 0.7 && wheelLoad(dip, 40 ** 2) > 1.3)
    assert.ok(wheelLoad(crest, 75 ** 2) >= 0.58 && wheelLoad(dip, 75 ** 2) <= 1.36)
    for (const apex of [12051, 16981]) {
      const s = dir * apex
      const inside = c.at(s, -2.8 * dir)
      const outer = c.at(s, 1.25 * dir)
      const guide = racingLine(c).path[(s + c.length) % c.length]
      assert.ok(guide.offset * dir < -2.55)
      assert.ok(inside.height < outer.height - 0.5)
      assert.ok(((inside.bank ?? 0) - (outer.bank ?? 0)) * dir > 0.08)
      const speed = (p: typeof inside) => cornerSpeed(vehicles.m4, p.bend, 0.85, 80, roadForces(p))
      assert.ok(speed(inside) > speed(outer) + 1)
    }
  }
})

test('gravel, rumble strips and asymmetric barriers follow the same road in reverse', () => {
  for (const c of [forward, reverse]) {
    const dir = c.reversed ? -1 : 1
    for (let d = 0; d < c.length; d++) {
      for (const side of [-1, 1]) {
        const s = dir * d
        const verge = c.vergeAt(s, side * dir)
        assert.deepEqual(verge, forward.vergeAt(d, side))
        assert.ok(Math.abs(verge.wall - c.vergeAt(s + 1, side * dir).wall) < 0.36)
        if (verge.wall > c.wall) {
          const p = c.at(s, verge.wall * side * dir)
          assert.ok(p.height > c.groundAt(p.x, p.z) + 0.15)
        }
      }
    }
    const run = (s: number, offset: number) => {
      const car = makeRace(c, 1, defaults).cars[0]
      car.distance = s * dir
      car.offset = offset * dir
      car.speed = 25
      drive(c, car, idleControls(), timeStep)
      return car
    }
    const grass = run(3860, 12)
    const sand = run(3860, -12)
    assert.ok(grass.jolt === 0 && sand.jolt === 0)
    assert.ok(grass.speed > sand.speed && sand.dirt === 1)
    assert.ok(Math.abs(sand.offset) > 11.99)
    const rail = run(3860, -20)
    const bound = c.vergeAt(rail.distance, rail.offset).wall
    assert.ok(Math.abs(rail.offset) <= wallLimit(rail, bound) + 1e-8)
    const straight = run(18600, -5.7)
    assert.equal(kerbContact(straight), 0)
    const strip = run(3860, 4)
    assert.ok(kerbContact(strip) > 0)
  }
})

test('a dry, unimpeded AI actually puts both front tyres in each bowl in either direction', () => {
  const idle = idleControls()
  for (const c of [forward, reverse]) {
    const sign = c.reversed ? -1 : 1
    for (const model of ['m4', 'amg', 'gt3r', 'formula'] as const) {
      for (const apex of [12051, 16981]) {
        const race = makeRace(c, 1, {
          ...defaults,
          mode: 'trial',
          vehicles: [model, model],
        })
        const target = c.reversed ? c.length - apex : apex
        const car = race.cars[0]
        car.distance = target - 500
        car.offset = 0
        car.speed = 24
        race.brains[0] = makeAI(c, car.spec, 'hard', 0, car.offset)
        race.phase = 'racing'
        while (car.distance < target && race.elapsed < 40) stepRace(race, [idle, idle])
        const inner = -sign * car.offset
        assert.ok(car.distance >= target)
        assert.ok(
          inner - 0.87 > concreteJoint && inner + 0.87 < car.roadEdge,
          `${model} ${apex} ${inner}`,
        )
      }
    }
  }
})

test('the measured lap has its own ghost slot without re-keying unrelated tracks', () => {
  const oldKey = (name: string) =>
    [name, 'F', defaults.vehicles[0], defaults.weather, defaults.time].join('|')
  assert.notEqual(trialKey(forward, defaults), oldKey(forward.name))
  assert.notEqual(trialKey(forward, defaults), trialKey(reverse, defaults))
  assert.equal(trialKey(circuits[0], defaults), oldKey(circuits[0].name))
})
