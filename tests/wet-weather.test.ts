import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { circuits } from '../src/game/circuit.ts'
import { makeRace, type Race } from '../src/game/race.ts'
import { conditions, type Weather } from '../src/game/setup.ts'
import { defaults, type Model } from '../src/game/vehicles.ts'
import {
  glassDarkness,
  glassState,
  incomingSpray,
  sweep,
  tyreSpray,
  wiper,
} from '../src/render/rain-state.ts'
import { wetView } from '../src/render/wet-view.ts'

function formation(weather: Weather = 'rain', model: Model = 'm4') {
  const race = makeRace(circuits[0], 2, { ...defaults, weather, vehicles: [model, 'amg'] })
  race.phase = 'racing'
  race.countdown = 0
  for (const car of race.cars) {
    car.speed = 45
    car.distance = 40 + 8 * car.id
    car.offset = 0
  }
  return race
}

function at(race: Race, seconds: number) {
  race.elapsed = seconds
  race.sky = conditions(race.rules.weather, race.rules.time, seconds)
  return glassState(race, race.cars[0], true)
}

test('both prototypes clear the same spray at dusk and at night with distinct lighting', () => {
  for (const model of ['orion', 'nova'] as const) {
    const race = formation('rain', model)
    const reference = at(race, 6.2)
    assert.ok(reference && reference.wake > 0)
    assert.equal(glassDarkness(race), 0)
    race.sky = conditions('rain', 'dusk', 6.2)
    assert.ok(glassDarkness(race) > 0 && glassDarkness(race) < 1)
    assert.deepEqual(glassState(race, race.cars[0], true), reference)
    race.sky = conditions('rain', 'night', 6.2)
    assert.equal(glassDarkness(race), 1)
    assert.deepEqual(glassState(race, race.cars[0], true), reference)
  }
  assert.equal(at(formation('rain', 'formula'), 6.2), undefined)
})

test('the GT motor eases out and back on the same clock through the launch countdown', () => {
  const race = formation()
  const [driver, other] = race.cars
  const angle = (t: number) => {
    race.countdown = 3 - t
    return wiper(race, driver, true).angle
  }
  assert.equal(angle(0), sweep.start)
  assert.ok(angle(0.1) < angle(0.2))
  assert.ok(Math.abs(angle(0.495) - sweep.end) < 1e-8)
  assert.ok(Math.abs(angle(0.2475) - angle(0.7425)) < 1e-8)
  assert.equal(angle(1.04), sweep.start)
  const left = angle(1.34)
  assert.notEqual(wiper(race, other, true).angle, left)
  assert.equal(wiper(race, driver, true).angle, left)
  const launch = angle(3)
  assert.equal(at(race, 0)?.angle, launch)
})

test('intermittent showers change dwell without shortening strokes and leave a drying film', () => {
  const race = formation('showers')
  assert.equal(at(race, 5), undefined)
  for (const t of [7.605, 13.495, 34.585, 43.62, 55.62])
    assert.ok(Math.abs((at(race, t)?.angle ?? 0) - sweep.end) < 1e-8)
  const wet = at(race, 25)
  const after = at(race, 45)
  assert.equal(race.sky.rain, 0)
  const dry = at(race, 62)
  assert.ok(wet && after && dry)
  assert.ok(wet.coat > after.coat && after.coat > dry.coat)
  assert.equal(after.angle, sweep.start)
  assert.equal(dry.angle, sweep.start)
  assert.equal(at(race, 72), undefined)
  assert.deepEqual(at(race, 45 + 74)?.angle, after.angle)
})

test('distance carries water up the glass at speed while gravity wins at rest', () => {
  const race = formation()
  const car = race.cars[0]
  car.speed = 0
  const start = at(race, 0)
  const parked = at(race, 1)
  car.distance += 45
  car.speed = 45
  car.lateral = 4
  const moving = at(race, 2)
  car.speed = 0
  const braked = at(race, 2)
  assert.ok(start && parked && moving && braked)
  assert.ok(parked.travel < start.travel && moving.travel > parked.travel)
  assert.ok(moving.air > parked.air && moving.slip > 0)
  assert.equal(moving.travel, braked.travel)
})

test('spray follows the wet lane across the lap seam and excludes slow or finished rivals', () => {
  const race = formation()
  const [car, rival] = race.cars
  const spray = () => incomingSpray(race, car)
  const near = spray()
  assert.ok(near > 0.9)
  assert.equal(incomingSpray(race, rival), 0)
  car.distance = race.circuit.length - 3
  rival.distance = 5
  assert.equal(spray(), near)
  rival.offset = 4
  assert.equal(spray(), 0)
  assert.ok(tyreSpray(race, car, rival) > 0)
  rival.offset = 0
  rival.speed = 6
  assert.equal(spray(), 0)
  rival.speed = 45
  rival.distance = 46
  assert.equal(tyreSpray(race, car, rival), 0)
  rival.distance = 5
  rival.finish = 4
  assert.equal(spray(), 0)
  rival.finish = null
  race.sky = conditions('clear', 'day', 2)
  assert.equal(spray(), 0)
})

test('reduced motion parks the wiper and freezes sparse drops without wake vibration', () => {
  const race = formation()
  const car = race.cars[0]
  const moving = glassState(race, car, true)
  const still = glassState(race, car, false)
  assert.ok(moving && still)
  assert.equal(still.wake, 0)
  assert.equal(still.angle, sweep.start)
  assert.ok(still.coat < moving.coat * 0.5)
  race.elapsed += 3
  car.distance += 135
  car.speed = 2
  car.yaw = 0.31
  assert.deepEqual(glassState(race, car, false), still)
})

test('front glass is isolated to wet, closed GTs and hidden before drawing the other pane', () => {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const wet = wetView(scene)
  const clear = formation('clear')
  const formula = formation('rain', 'formula')
  const gt = formation('snow')
  wet.show(clear, clear.cars[0], 'windshield', camera, true)
  wet.show(formula, formula.cars[0], 'windshield', camera, false)
  assert.equal(glassState(formula, formula.cars[0], true), undefined)
  for (const mode of ['chase', 'bumper', 'cockpit'] as const)
    wet.show(gt, gt.cars[0], mode, camera, true)
  assert.equal(scene.children.length, 0)
  wet.show(gt, gt.cars[0], 'windshield', camera, true)
  assert.equal(scene.children.length, 1)
  assert.ok(scene.children[0].visible)
  wet.hide()
  wet.show(gt, gt.cars[1], 'bumper', camera, true)
  assert.equal(scene.children[0].visible, false)
})
