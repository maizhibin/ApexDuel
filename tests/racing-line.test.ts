import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asphaltEdge, type Circuit, circuits, clamp, wrap } from '../src/game/circuit.ts'
import { drive, maxTurnRate } from '../src/game/dynamics.ts'
import { makeRace, timeStep } from '../src/game/race.ts'
import { type Cue, racingLine, turnCue } from '../src/game/racing-line.ts'
import type { Weather } from '../src/game/setup.ts'
import { defaults, garage, type Model, vehicles } from '../src/game/vehicles.ts'

test('the closed line stays smooth and uses the inside of every left and right apex', () => {
  for (const c of circuits) {
    const { path } = racingLine(c)
    assert.equal(path.length, c.samples.length)
    for (const [i, p] of path.entries()) {
      assert.ok(Math.abs(p.offset) + vehicles.formula.width / 2 < asphaltEdge)
      assert.ok(p.ds > 0.8 && p.ds < 1.2)
      assert.ok(Math.abs(p.offset - path[wrap(i - 1, path.length)].offset) < 0.3)
    }
    let entry = -1
    for (const [i, sample] of c.samples.entries()) {
      if (Math.abs(sample.bend) > 0.004) {
        if (entry < 0) entry = i
      } else if (entry >= 0) {
        const apex = Math.round((entry + i) / 2)
        const inside = Math.sign(c.samples[apex].bend)
        assert.ok(path[apex].offset * inside > 3, `${c.name} at ${apex}`)
        // The first corner has long straights on both sides.
        if (entry === c.samples.findIndex((p) => Math.abs(p.bend) > 0.004)) {
          assert.ok(path[entry - 40].offset * inside < -3)
          assert.ok(path[i + 40].offset * inside < -3)
        }
        entry = -1
      }
    }
  }
})

test('there is room to lift before braking and faster approaches move the zone upstream', () => {
  for (const c of circuits) {
    const line = racingLine(c)
    const entry = c.samples.findIndex((p) => Math.abs(p.bend) > 0.004)
    function approach(kmh: number) {
      const { risk } = line.forCar({ speed: kmh / 3.6, spec: vehicles.m4, distance: 0 })
      const lift = line.path.findIndex((_, i) => risk(i) >= 0.29)
      const brake = line.path.findIndex((_, i) => risk(i) >= 0.78)
      assert.ok(lift > 0 && brake - lift > 18 && brake < entry)
      for (let i = 0; i < entry; i++) assert.ok(risk(i) <= risk(i + 1) + 0.001)
      assert.equal(risk(entry + 30), 1)
      return brake
    }
    assert.ok(approach(220) + 30 < approach(175))
    for (const speed of [-12, 0, 18]) {
      const { risk } = line.forCar({ speed, spec: vehicles.m4, distance: 0 })
      assert.ok(line.path.every((_, i) => risk(i) === 0))
    }
  }
})

test('each driver has an independent speed budget, including through the lap seam', () => {
  const c = circuits[0]
  const line = racingLine(c)
  const a = { speed: 50, distance: 240, spec: vehicles.m4 }
  const gt = line.forCar(a)
  const formula = line.forCar({ ...a, spec: vehicles.formula })
  assert.equal(gt.urgency, 1)
  assert.ok(formula.urgency < 0.25)
  assert.equal(line.forCar({ ...a, speed: 34 }).urgency, 0)
  assert.equal(gt.risk(240), 1)
  const late = { ...a, speed: a.spec.top, distance: c.length - 10 }
  const flying = line.forCar(late)
  const grid = line.forCar({ ...late, distance: -10 })
  assert.ok(flying.urgency > 0.3)
  assert.equal(flying.urgency, grid.urgency)
  assert.equal(flying.risk(line.path.length + 15), grid.risk(15))
  assert.equal(line.forCar(late, 10).urgency, 0)
})

test('small throttle changes near a colour boundary do not flicker the turn prompt', () => {
  let cue: Cue = 'clear'
  const cues = [0.32, 0.23, 0.8, 0.71, 0.52, 0.1].map((v) => {
    cue = turnCue(v, cue)
    return cue
  })
  assert.deepEqual(cues, ['lift', 'lift', 'brake', 'brake', 'lift', 'clear'])
})

// Drive with discrete key presses every 100 ms. The same steering controller
// follows the line in both runs. Only the throttle and brake strategy differ.
function follow(c: Circuit, model: Model, heed: boolean, weather: Weather = 'clear') {
  const car = makeRace(c, 1, { ...defaults, weather, vehicles: [model, model] }).cars[0]
  const { path, forCar } = racingLine(c)
  const goal = heed ? c.length : 320
  let cue: Cue = 'clear'
  let maxOffset = 0
  let firstLift = Infinity
  let firstBrake = Infinity
  for (let t = 0; t < 1000 && car.distance < goal; t++) {
    const { speed, distance, offset, slip, yaw } = car
    const { urgency } = forCar(car, c.length - distance)
    cue = turnCue(urgency, cue)
    if (cue === 'lift') firstLift = Math.min(firstLift, distance)
    if (cue === 'brake') firstBrake = Math.min(firstBrake, distance)
    const target = path[Math.floor(wrap(distance + speed * 0.39, c.length) / c.step)]
    const lateral = clamp((target.offset - offset) * 1.9, -12, 12)
    const bend = c.at(distance + speed * 0.19).bend
    const v = Math.max(speed, 12)
    const heading = yaw + Math.atan2(slip, v)
    const steer = (bend * speed * 0.36 + (5 * lateral) / v - heading * 0.78) / maxTurnRate(speed)
    const keys = {
      left: steer < -0.265,
      right: steer > 0.265,
      gas: !heed || cue === 'clear',
      brake: heed && cue === 'brake',
    }
    for (let j = 0; j < 12; j++) {
      drive(c, car, keys, timeStep)
      maxOffset = Math.max(maxOffset, Math.abs(car.offset))
    }
  }
  assert.ok(car.distance >= goal)
  return { maxOffset, firstLift, firstBrake }
}

test('recommended wet and snow tyres can follow the live cues for a complete lap', () => {
  for (const weather of ['rain', 'snow'] as const)
    for (const c of circuits)
      for (const model of garage)
        assert.ok(
          follow(c, model, true, weather).maxOffset < asphaltEdge,
          `${weather} · ${model} · ${c.name}`,
        )
})

test('all five cars can follow the cues for a lap, holding full throttle runs wide in turn one', () => {
  for (const c of circuits) {
    const entry = c.samples.findIndex((p) => p.bend > 0.004)
    for (const model of garage) {
      const name = `${model} · ${c.name}`
      const guided = follow(c, model, true)
      assert.ok(guided.maxOffset < asphaltEdge, name)
      const flat = follow(c, model, false)
      assert.ok(flat.firstLift < flat.firstBrake && flat.firstBrake < entry, name)
      assert.ok(flat.maxOffset > asphaltEdge, name)
    }
  }
})
