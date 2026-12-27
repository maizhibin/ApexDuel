import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  asphaltEdge,
  type Circuit,
  circuitFor,
  circuits,
  clamp,
  layouts,
  makeCircuit,
  wrap,
} from '../src/game/circuit.ts'
import { drive, maxTurnRate } from '../src/game/dynamics.ts'
import { makeRace, timeStep } from '../src/game/race.ts'
import { type Cue, racingLine, turnCue } from '../src/game/racing-line.ts'
import type { Weather } from '../src/game/setup.ts'
import { defaults, garage, type Model, vehicles } from '../src/game/vehicles.ts'

const routes = circuits.flatMap((c) => [c, circuitFor(c.index, true)])

test('lines use the inside of circuit turns and stay on the right half of city roads', () => {
  for (const c of routes) {
    const { path } = racingLine(c)
    const city = c.series === 'city'
    assert.equal(path.length, c.samples.length)
    for (const [i, p] of path.entries()) {
      assert.ok(
        Math.abs(p.offset) + vehicles.formula.width / 2 < (c.samples[i].halfWidth ?? asphaltEdge),
      )
      if (city) assert.ok(p.offset - vehicles.formula.width / 2 > 0)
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
        if (c.surveyed) {
          // Short curvature peaks in compound bends aren't separate
          // turns. Keep the inside arc long enough in very tight hairpins.
          if ((i - entry) * c.step >= 28) {
            const peak = Math.max(...c.samples.slice(entry, i).map((p) => Math.abs(p.bend)))
            const cut = c.series === 'ring' ? 1.9 : Math.min(2.5, 0.16 / peak)
            assert.ok(path[apex].offset * inside > cut, `${c.name} at ${apex}`)
          }
          entry = -1
          continue
        }
        if (city) {
          // The street line aims for the inside of sustained turns relative
          // to its own lane. Short kinks can be part of a longer approach.
          if ((i - entry) * c.step >= 28)
            assert.ok((path[apex].offset - 3.6) * inside > 1.7, `${c.name} at ${apex}`)
          entry = -1
          continue
        }
        assert.ok(path[apex].offset * inside > 3, `${c.name} at ${apex}`)
        if (!c.reversed && entry === c.samples.findIndex((p) => Math.abs(p.bend) > 0.004)) {
          assert.ok(path[entry - 40].offset * inside < -3)
          assert.ok(path[i + 40].offset * inside < -3, c.name)
        }
        entry = -1
      }
    }
  }
})

test('there is room to lift before braking and faster approaches move the zone upstream', () => {
  for (const c of routes.filter((c) => !c.reversed || c.series === 'city')) {
    const line = racingLine(c)
    // Test the same tight turn on Nanshan Road from either long approach.
    // The gentler Beishan sweeper only calls for a lift at 175 km/h.
    // Use the climb to Flugplatz for a rolling approach on the Nordschleife.
    const from =
      c.series === 'city' ? (c.reversed ? c.length - 4660 : 4000) : c.series === 'ring' ? 1800 : 0
    const start = Math.ceil(from / c.step)
    const entry = c.samples.findIndex((p, i) => i >= start && Math.abs(p.bend) > 0.004)
    function approach(kmh: number) {
      const { risk } = line.forCar({ speed: kmh / 3.6, spec: vehicles.m4, distance: from })
      const lift = line.path.findIndex((_, i) => i >= start && risk(i) >= 0.29)
      const brake = line.path.findIndex((_, i) => i >= start && risk(i) >= 0.78)
      assert.ok(lift > start && brake - lift > 18 && brake < entry)
      for (let i = start; i < entry; i++) assert.ok(risk(i) <= risk(i + 1) + 0.001)
      assert.equal(risk(entry + 30), 1)
      return brake
    }
    assert.ok(approach(220) + 30 < approach(175))
    for (const speed of [-12, 0, c.surveyed ? 10 : 18]) {
      const { risk } = line.forCar({ speed, spec: vehicles.m4, distance: 0 })
      assert.ok(line.path.every((_, i) => risk(i) === 0))
    }
  }
})

test('a moderate approach to the first Beishan sweeper calls for a lift without overbraking', () => {
  const city = circuits.find((c) => c.series === 'city')
  assert.ok(city)
  const line = racingLine(city)
  const entry = city.samples.findIndex((p) => p.bend > 0.004)
  const exit = city.samples.findIndex((p, i) => i > entry && p.bend < 0.004)
  assert.ok(entry > 0 && exit > entry)
  function cues(kmh: number) {
    const { risk } = line.forCar({ speed: kmh / 3.6, spec: vehicles.m4, distance: 0 })
    return line.path.slice(0, exit).map((_, i) => turnCue(risk(i), 'clear'))
  }
  const moderate = cues(175)
  assert.equal(moderate[entry], 'lift')
  assert.ok(!moderate.includes('brake'))
  assert.ok(cues(220).slice(0, entry).includes('brake'))
})

test('brake cues move earlier downhill and later uphill relative to a flat Nordschleife', () => {
  const ring = circuits.find((c) => c.series === 'ring')
  assert.ok(ring)
  const layout = layouts[ring.index]
  assert.ok('survey' in layout)
  // Isolate longitudinal gravity, keeping the bank and normal load fixed.
  const level = makeCircuit({
    ...layout,
    survey: () => layout.survey().map((p) => ({ ...p, grade: 0, height: 0 })),
  })
  const car = makeRace(ring, 1, { ...defaults, weather: 'snow' }).cars[0]
  car.speed = 220 / 3.6
  function brakePoints(c: Circuit) {
    const { risk } = racingLine(c).forCar(car)
    function nextBrake(start: number) {
      for (let d = start; d < start + 400; d++) if (risk(d - 1) < 0.78 && risk(d) >= 0.78) return d
      assert.fail(`no braking prompt after ${start} m`)
    }
    return { climb: nextBrake(10500), descent: nextBrake(3920) }
  }
  const actual = brakePoints(ring)
  const flat = brakePoints(level)
  assert.ok(actual.climb > flat.climb)
  assert.ok(actual.descent < flat.descent)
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
  const car = makeRace(c, 1, { ...defaults, mode: 'trial', weather, vehicles: [model, model] }).cars[0]
  const { path, forCar } = racingLine(c)
  const narrow = c.surveyed
  const ticks = Math.max(1000, Math.ceil(c.length / 2.3))
  let cue: Cue = 'clear'
  let maxOver = -Infinity
  let firstLift = Infinity
  let firstBrake = Infinity
  for (let t = 0; t < ticks && car.distance < c.length; t++) {
    const { speed, distance, offset, slip, yaw } = car
    const { urgency } = forCar(car, c.length - distance)
    cue = turnCue(urgency, cue)
    if (cue === 'lift') firstLift = Math.min(firstLift, distance)
    if (cue === 'brake') firstBrake = Math.min(firstBrake, distance)
    // For narrow linked bends look a little farther ahead and allow for
    // the rotation already in progress during the next 100 ms key press.
    const target = path[Math.floor(wrap(distance + speed * (narrow ? 0.65 : 0.39), c.length) / c.step)]
    // Ease across from the grid. At low speed aim for a shallow approach
    // angle and unwind before the car has rotated all the way to the line.
    const tracking =
      clamp((target.offset - offset) * (narrow ? 1.45 : 1.9), -12, 12) * clamp(speed / 35, 0, 1)
    const bend = c.at(distance + speed * (narrow ? 0.24 : 0.19)).bend
    const v = Math.max(speed, 12)
    const lateral = clamp(tracking, -0.18 * v, 0.18 * v)
    const heading = yaw + Math.atan2(slip, v)
    const slow = clamp((34 - speed) / 12, 0, 1)
    const rotation = car.yawRate - c.at(distance).bend * speed
    const unwind = slow * (2.7 * heading + 0.55 * rotation + 0.48 * car.steer)
    // When sliding, the car's nose can already be past the target heading.
    const excessYaw = yaw - clamp(yaw, -0.12, 0.12)
    const yawCorrection = narrow ? (heading + 0.1 * rotation) * 2 : heading * 0.78 + 1.3 * excessYaw
    // Account for steering already applied when entering the new routes'
    // long braking zones at top speed. Inputs remain discrete key presses.
    const damping = narrow ? car.steer * 0.35 : c.reversed || c.lapLength ? car.steer * 0.33 : 0
    const steer =
      (bend * speed * 0.36 + (5 * lateral) / v - yawCorrection - damping - unwind) / maxTurnRate(speed)
    const keys = {
      left: steer < -0.265,
      right: steer > 0.265,
      gas: !heed || cue === 'clear',
      brake: heed && cue === 'brake',
    }
    for (let j = 0; j < 12; j++) {
      drive(c, car, keys, timeStep)
      maxOver = Math.max(maxOver, Math.abs(car.offset) - car.roadEdge)
      // Once the flat-out run leaves the road, the braking comparison is complete.
      if (!heed && maxOver > 0) return { maxOver, firstLift, firstBrake, firstRunoff: car.distance }
    }
  }
  assert.ok(car.distance >= c.length, `${weather} · ${model} · ${c.name} at ${car.distance} m`)
  return { maxOver, firstLift, firstBrake, firstRunoff: Infinity }
}

test('recommended wet and snow tyres can follow the live cues for a complete lap', () => {
  for (const weather of ['rain', 'snow'] as const)
    for (const c of routes)
      for (const model of garage)
        assert.ok(follow(c, model, true, weather).maxOver < 0, `${weather} · ${model} · ${c.name}`)
})

test('all cars can follow a lap in both directions, ignoring the braking cue runs wide', () => {
  for (const c of routes) {
    // Beishan Street opens with fast sweepers before the first tight bend.
    const threshold = c.series === 'city' || c.series === 'ring' ? 0.015 : 0.004
    const entry = c.samples.findIndex((p) => Math.abs(p.bend) > threshold) * c.step
    for (const model of garage) {
      const name = `${model} · ${c.name} · ${c.reversed ? 'reverse' : 'forward'}`
      const guided = follow(c, model, true)
      assert.ok(guided.maxOver < 0, name)
      const flat = follow(c, model, false)
      assert.ok(flat.firstLift < flat.firstBrake && flat.firstBrake < flat.firstRunoff, name)
      if (!c.reversed || c.series === 'city') assert.ok(flat.firstBrake < entry, name)
      assert.ok(flat.maxOver > 0, name)
    }
  }
})
