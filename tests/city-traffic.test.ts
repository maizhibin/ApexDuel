import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits, wrap } from '../src/game/circuit.ts'
import { returnToRing } from '../src/game/city-drive.ts'
import { signalCycle, signalState, stopLine, streetSignals } from '../src/game/city-signals.ts'
import { streetNetwork } from '../src/game/city-streets.ts'
import {
  makeTraffic,
  stepTraffic,
  streetBodies,
  type TrafficCar,
  trafficPoint,
} from '../src/game/city-traffic.ts'
import { drive } from '../src/game/dynamics.ts'
import { hangzhouBridges, hangzhouJunctions, hangzhouRoadAt } from '../src/game/hangzhou.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { raceRecorder } from '../src/game/replay.ts'
import { conditions } from '../src/game/setup.ts'
import { trafficRoutes } from '../src/game/traffic-routes.ts'
import { defaults } from '../src/game/vehicles.ts'
import { distantStreetModel, streetModel, streetWheel } from '../src/render/street-models.ts'

const city = circuits[circuits.findIndex((c) => c.series === 'city')]
const clear = conditions('clear', 'day', 0)
function single(lane: number, s: number): TrafficCar {
  const base = makeTraffic(city).find((v) => v.lane === lane)
  assert.ok(base)
  return { ...base, leader: -1, distance: s, speed: 13 * base.direction, cruise: 13 }
}

test('only city races get deterministic ambient traffic, with a clear launch and a free passing lane', () => {
  assert.deepEqual(makeTraffic(city, 'off'), [])
  assert.deepEqual(makeTraffic(circuits[0], 'heavy'), [])
  assert.deepEqual(makeRace(city, 1, { ...defaults, mode: 'trial' }).traffic, [])
  assert.deepEqual(makeTraffic(city), makeTraffic(city, 'normal'))
  let previous = 0
  for (const density of ['light', 'normal', 'heavy'] as const) {
    const flow = makeTraffic(city, density)
    assert.ok(flow.length > previous)
    previous = flow.length
    assert.deepEqual(new Set(flow.map((v) => v.kind)), new Set(Object.keys(streetBodies)))
    assert.deepEqual(new Set(flow.map((v) => v.offset)), new Set([-5.65, 1.9, 5.65]))
    for (const v of flow) {
      assert.ok(v.distance > 110 && v.distance < city.length - 150)
      assert.equal(Math.sign(v.speed), Math.sign(v.offset))
      assert.equal(flow[v.leader].lane, v.lane)
      assert.notEqual(v.leader, v.id)
    }
  }
})

test('traffic circulates in both directions through the finish seam without forming a single convoy', () => {
  for (const route of [city, circuitFor(city.index, true)]) {
    const flow = makeTraffic(route, 'heavy')
    for (let i = 0; i < 120 * 120; i++) {
      stepTraffic(route, flow, [], clear, timeStep)
      if (i % 120) continue
      for (const v of flow) {
        const lead = flow[v.leader]
        const separation = wrap((lead.distance - v.distance) * v.direction, route.length)
        assert.ok(separation > (lead.length + v.length) / 2)
        assert.ok(v.direction * v.speed > 0)
      }
    }
    assert.ok(flow.some((v) => v.distance < 0))
    assert.ok(flow.some((v) => v.distance > route.length))
    const sorted = flow.map((v) => wrap(v.distance, route.length)).sort((a, b) => a - b)
    assert.ok(sorted.every((s, i) => wrap(sorted[(i + 1) % sorted.length] - s, route.length) < 700))
  }
})

test('headway accounts for parked drivers, then the queue starts moving again', () => {
  const car = makeRace(city, 1).cars[0]
  car.offset = 5.65
  car.distance = 56
  const front = single(5.65, 22),
    follower = single(5.65, 2)
  Object.assign(front, { id: 0 })
  Object.assign(follower, { id: 1, leader: 0, pitch: 30 })
  const pair = [front, follower]
  for (let i = 0; i < 120 * 12; i++) stepTraffic(city, pair, [car], clear, timeStep)
  assert.ok(front.braking && follower.braking && front.speed < 0.1 && follower.speed < 0.1)
  assert.ok(car.distance - front.distance > (front.length + car.spec.length) / 2)
  assert.ok(front.distance - follower.distance > (front.length + follower.length) / 2)
  assert.equal(car.jolt, 0)
  car.offset = -1.9
  for (let i = 0; i < 120 * 6; i++) stepTraffic(city, pair, [car], clear, timeStep)
  assert.ok(front.distance > car.distance && follower.speed > 4)
  assert.ok(!front.braking)
})

test('wet pavement, night and snow reduce the free-flow speed without reversing a car', () => {
  function speed(sky: typeof clear) {
    const v = single(-5.65, 80)
    for (let i = 0; i < 360; i++) stepTraffic(city, [v], [], sky, timeStep)
    return -v.speed
  }
  const dry = speed(clear),
    night = speed(conditions('clear', 'night', 0))
  const wet = speed(conditions('rain', 'day', 0)),
    snow = speed(conditions('snow', 'day', 0))
  assert.ok(dry > night && night > wet && wet > snow && snow > 0)
})

test('both split-screen drivers and AI racers receive real contact impulses across laps', () => {
  const { cars } = makeRace(city, 1, { ...defaults, mode: 'duel', duelOpponents: 2 })
  assert.equal(cars.length, 4)
  const flow = cars.map((car, i) => {
    const v = single(i % 2 ? 1.9 : 5.65, 2 + i * 21)
    Object.assign(car, {
      offset: v.lane,
      distance: city.length + v.distance - 4,
      speed: 61,
      cruising: true,
    })
    return v
  })
  stepTraffic(city, flow, cars, clear, timeStep)
  for (const [i, car] of cars.entries()) {
    const v = flow[i]
    assert.ok(car.jolt > 0.5 && !car.cruising && car.speed < 45)
    assert.ok(v.braking && v.speed > 13)
    assert.ok(city.length + v.distance - car.distance >= (car.spec.length + v.length) / 2)
  }
})

test('a head-on blocks the nose, slows the car, then allows it to pull clear', () => {
  const car = makeRace(city, 1).cars[0]
  Object.assign(car, { speed: 37, distance: 5, offset: -5.65 })
  const v = single(-5.65, 32)
  let peak = 0,
    slowest = Infinity
  for (let i = 0; i < 120 * 4; i++) {
    drive(city, car, { ...idleControls(), gas: true }, timeStep)
    stepTraffic(city, [v], [car], clear, timeStep)
    peak = Math.max(peak, car.jolt)
    slowest = Math.min(slowest, car.speed)
    if (Math.abs(car.distance - v.distance) < (car.spec.length + v.length) / 2 - 0.2) {
      assert.ok(Math.abs(car.offset - v.offset) > (v.width + car.spec.width) / 2 - 0.1)
    }
  }
  assert.ok(peak > 0.8 && slowest < 5)
  assert.ok(car.distance > v.distance + 5 && car.speed > 8 && v.speed < 0)
})

test('free drive uses the actual heading and moves the world pose, skipping distant side roads', () => {
  const { cars } = makeRace(city, 1, { ...defaults, city: { tour: true, traffic: 'normal' } })
  const car = cars[0]
  const street = car.street
  assert.ok(street)
  const v = single(1.9, 12)
  const p = city.at(16, 1.9)
  Object.assign(car, { distance: 16, speed: 30, offset: 50 })
  Object.assign(street, { x: p.x, z: p.z, heading: Math.PI })
  stepTraffic(city, [v], cars, clear, timeStep)
  assert.equal(car.jolt, 0)
  assert.equal(street.z, p.z)
  car.offset = 1.9
  stepTraffic(city, [v], cars, clear, timeStep)
  assert.ok(car.jolt > 0.7 && car.speed < 22)
  assert.ok(street.z < p.z && car.distance > 16)
})

test('traffic models match the physical hulls and have a lightweight distance silhouette', () => {
  const wheel = streetWheel()
  for (const kind of ['sedan', 'suv', 'taxi', 'bus'] as const) {
    const model = streetModel(kind)
    const far = distantStreetModel(kind === 'taxi' ? 'sedan' : kind)
    const { length, width } = streetBodies[kind]
    model.body.computeBoundingBox()
    const bounds = model.body.boundingBox
    assert.ok(
      bounds && Math.abs(bounds.min.z + length / 2) < 0.06 && Math.abs(bounds.max.z - length / 2) < 0.06,
    )
    assert.ok(bounds.max.x >= width / 2 - 0.01)
    assert.ok(model.lamps.some((l) => l.rear) && model.lamps.some((l) => !l.rear))
    assert.equal(model.labels.filter((label) => label.row < 0).length, 2)
    assert.ok(far.index && far.index.count / 3 < 160)
    for (const g of [model.body, model.fixed, far, wheel]) {
      assert.ok(g.getAttribute('position').array.every(Number.isFinite))
      assert.ok(g.getAttribute('normal').array.every(Number.isFinite))
    }
    model.body.dispose()
    model.fixed.dispose()
    far.dispose()
  }
  wheel.dispose()
})

test('free-drive side roads use separate closed routes and the whole SUV stays on mapped pavement', () => {
  const forward = trafficRoutes(false),
    reverse = trafficRoutes(true)
  for (const name of ['西湖大道', '武林路', '平海路'])
    assert.ok(forward.some((route) => route.name === name))
  const net = streetNetwork()
  for (const [i, route] of forward.entries()) {
    const start = route.at(0),
      end = route.at(route.length - 0.01)
    assert.ok(Math.hypot(start.x - end.x, start.z - end.z) < 0.02)
    assert.ok(start.tx * end.tx + start.tz * end.tz > 0.999)
    for (let s = 0; s < route.length; s += 0.9) {
      const p = route.at(s),
        q = reverse[i].at(s)
      assert.ok(Math.hypot(p.x + q.x, p.z + q.z) < 0.01)
      const norm = Math.hypot(p.tx, p.tz)
      assert.ok(norm > 0.98 && Math.hypot(p.tx + q.tx, p.tz + q.tz) < 1e-6)
      assert.equal(p.height, -0.025)
      for (const a of [-2.41, 0, 2.41])
        for (const b of [-0.975, 0.975]) {
          const edge = net.nearest(
            p.x + (a * p.tx - b * p.tz) / norm,
            p.z + (a * p.tz + b * p.tx) / norm,
          ).edge
          assert.ok(edge < 0, route.name)
        }
    }
  }
  let count = 0
  for (const density of ['off', 'light', 'normal', 'heavy'] as const) {
    const result = makeTraffic(city, density, true)
    const main = result.filter((v) => !v.branch)
    const grid = makeTraffic(city, density)
    assert.deepEqual(main.slice(2), grid.slice(2))
    if (density !== 'off') {
      // Put a passing car and an oncoming one in view for a tour. Only
      // the grid clearance changes, never their lanes, order or physics.
      assert.ok(main[0].distance > -22 && main[0].distance < 0)
      assert.ok(main[1].distance > 0 && main[1].distance < 70)
      for (const id of [0, 1]) assert.deepEqual({ ...main[id], distance: grid[id].distance }, grid[id])
    }
    const branches = result.filter((v) => v.branch)
    if (density === 'off') assert.equal(branches.length, 0)
    else {
      assert.ok(branches.length > count)
      assert.equal(new Set(branches.map((v) => v.branch)).size, forward.length)
      for (const v of branches) {
        assert.notEqual(v.kind, 'bus')
        if (v.leader !== -1) assert.equal(result[v.leader].branch, v.branch)
      }
    }
    count = branches.length
  }
})

test('a branch vehicle brakes for a stopped driver and resolves actual world-space collisions', () => {
  for (const route of [city, circuitFor(city.index, true)]) {
    const race = makeRace(route, 1, { ...defaults, city: { tour: true, traffic: 'normal' } })
    const car = race.cars[0],
      street = car.street
    const v = race.traffic.find((v) => v.branch?.name === '平海路')
    assert.ok(v?.branch && street)
    Object.assign(v, { distance: 0, leader: -1, speed: 9 })
    const p = v.branch.at(26)
    car.offset = 50
    Object.assign(street, { x: p.x, z: p.z, heading: Math.atan2(p.tx, -p.tz) })
    for (let i = 0; i < 120 * 9; i++) stepTraffic(route, [v], [car], clear, timeStep)
    assert.ok(v.braking && v.speed < 0.1)
    assert.ok(v.distance < 26 - (car.spec.length + v.length) / 2)
    assert.equal(car.jolt, 0)
    const behind = v.branch.at(v.distance - 4)
    car.speed = 34
    Object.assign(street, { x: behind.x, z: behind.z })
    stepTraffic(route, [v], [car], clear, timeStep)
    assert.ok(car.jolt > 0.5 && car.speed < 25)
    assert.ok(Math.hypot(street.x - behind.x, street.z - behind.z) > 0.4)
    assert.equal(car.offset, 50)
  }
})

test('tour replays follow the same branch across the loop seam, with no reset to a ring-road pose', () => {
  const race = makeRace(city, 1, { ...defaults, city: { tour: true, traffic: 'normal' } })
  const v = race.traffic.find((v) => v.branch?.name === '武林路')
  assert.ok(v?.branch)
  v.distance = v.branch.length - 0.925
  race.phase = 'racing'
  const recorder = raceRecorder(race)
  recorder.capture()
  const start = trafficPoint(city, v)
  for (let i = 0; i < 120; i++) {
    stepRace(race, [idleControls(), idleControls()])
    recorder.capture()
  }
  const clip = recorder.clip()
  assert.ok(clip && v.distance > v.branch.length)
  let previous = start
  for (let i = 0; i <= 60; i++) {
    const sampled: TrafficCar = clip.sample(i / 60).traffic[v.id]
    assert.equal(sampled.branch, v.branch)
    const p = trafficPoint(city, sampled)
    assert.ok(Math.hypot(p.x - previous.x, p.z - previous.z) < 0.25)
    previous = p
  }
  const end = trafficPoint(city, v)
  assert.ok(Math.hypot(end.x - previous.x, end.z - previous.z) < 1e-4)
})

test('signal phases match mapped zebra crossings, replay time and the always-green race setting', () => {
  const crossings = new Set<number>()
  let last = -100
  for (const j of hangzhouJunctions) {
    if (
      j.s - last < 48 ||
      j.name === hangzhouRoadAt(j.s).name ||
      hangzhouBridges.some((b) => Math.abs(j.s - b.s) < 59)
    )
      continue
    crossings.add(j.s)
    last = j.s
  }
  assert.ok(streetSignals.length >= 5 && streetSignals.length <= 9)
  for (const name of ['平海路', '解放路', '庆春路'])
    assert.ok(streetSignals.some((j) => j.name === name))
  for (const light of streetSignals) {
    assert.ok(crossings.has(light.s))
    assert.equal(signalState(light).lamp, 'green')
    assert.equal(signalState(light).seconds, 0)
    const start = signalCycle - light.offset
    assert.equal(signalState(light, start + 20.9).lamp, 'green')
    assert.equal(signalState(light, start + 21).lamp, 'amber')
    assert.equal(signalState(light, start + 23.99).lamp, 'amber')
    assert.equal(signalState(light, start + 24).lamp, 'red')
    assert.equal(signalState(light, start + 24).seconds, 12)
    assert.deepEqual(signalState(light, start + 30.25), signalState(light, start + 30.25 + signalCycle))
  }
})

test('opposing traffic queues behind each stop line and moves off again in either map orientation', () => {
  for (const reverse of [true, false])
    for (const light of streetSignals) {
      const course = circuitFor(city.index, reverse)
      const center = reverse ? city.length - light.s : light.s
      const begin = 21 - light.offset
      for (const lane of [-5.65, 1.9, 5.65]) {
        const dir = Math.sign(lane),
          line = center - dir * stopLine
        const lead = single(lane, line - dir * 44)
        const next = single(lane, line - dir * 68)
        if (lane === 5.65)
          Object.assign(lead, {
            kind: 'bus',
            length: streetBodies.bus.length,
            width: streetBodies.bus.width,
          })
        Object.assign(lead, { id: 0 })
        Object.assign(next, { id: 1, leader: 0, pitch: 24 })
        const pair = [lead, next]
        const sky = lane === 1.9 ? conditions('snow', 'night', 0) : clear
        for (let tick = 0; tick < 14.7 * 120; tick++) {
          const prev = lead.speed
          stepTraffic(course, pair, [], sky, timeStep, begin + tick * timeStep)
          assert.ok(Math.abs(prev - lead.speed) < 5 * timeStep)
          assert.ok((lead.distance - next.distance) * dir > (lead.length + next.length) / 2)
        }
        assert.ok(
          lead.braking && next.braking && Math.abs(lead.speed) < 0.01 && Math.abs(next.speed) < 0.1,
        )
        const p = trafficPoint(course, lead),
          target = course.at(line, lane)
        const gap = ((target.x - p.x) * target.tx + (target.z - p.z) * target.tz) * dir - lead.length / 2
        assert.ok(gap > 0.48 && gap < 1.1, `${light.name} ${gap}`)
        for (let i = 0; i < 5 * 120; i++)
          stepTraffic(course, pair, [], sky, timeStep, begin + 15 + i * timeStep)
        assert.ok((lead.distance - center) * dir > 0 && next.speed * dir > 2.5)
      }
    }
})

test('a committed car clears amber, races do not stop, and a red light never locks a driver on the ring', () => {
  const light = streetSignals.find((j) => j.name === '平海路')
  assert.ok(light)
  const amber = 21 - light.offset
  const v = single(5.65, light.s - stopLine - 7)
  for (let i = 0; i < 120; i++) stepTraffic(city, [v], [], clear, timeStep, amber + i * timeStep)
  assert.ok(v.distance > light.s && !v.braking)
  const raceCar = single(1.9, light.s - 25)
  for (let i = 0; i < 3 * 120; i++) stepTraffic(city, [raceCar], [], clear, timeStep)
  assert.ok(raceCar.distance > light.s)
  const race = makeRace(city, 1, { ...defaults, mode: 'solo', city: { tour: true, traffic: 'heavy' } })
  const car = race.cars[0]
  const signalRed = 24 - light.offset
  race.elapsed = signalRed
  race.phase = 'racing'
  const behind = light.s - 6.35
  race.traffic = [single(1.9, behind), single(5.65, behind)]
  for (const other of race.traffic) other.speed = 0
  car.distance = light.s
  returnToRing(race, car)
  assert.ok(
    race.traffic.every(
      (other) =>
        Math.abs(other.distance - car.distance) >= 15 || Math.abs(other.offset - car.offset) > 3,
    ),
  )
  const p = city.at(behind, -1.9)
  Object.assign(car, { distance: behind, offset: -1.9, speed: 14 })
  assert.ok(car.street)
  Object.assign(car.street, { x: p.x, z: p.z, heading: Math.atan2(p.tx, -p.tz) })
  const recorder = raceRecorder(race)
  recorder.capture()
  for (let i = 0; i < 120; i++) {
    stepRace(race, [{ ...idleControls(), gas: true }, idleControls()])
    recorder.capture()
  }
  assert.ok(car.distance > light.s && car.speed > 15 && car.jolt === 0)
  const clip = recorder.clip()
  assert.ok(clip)
  const sample = clip.sample(0.75)
  assert.ok(sample.traffic.every((other) => other.braking && other.distance < light.s - stopLine))
  assert.equal(signalState(light, sample.elapsed).lamp, 'red')
})

test('amber before the tight reverse Jiefang bend anticipates the speed drop through the corner', () => {
  const light = streetSignals.find((l) => l.name === '解放路')
  assert.ok(light)
  const route = circuitFor(city.index, true)
  const line = city.length - light.s - stopLine
  // A constant-speed check would commit at 20 m/s, then panic-brake a
  // few centimetres from the stop line after slowing down for the corner.
  const vehicle = single(1.9, line - 46.25)
  vehicle.speed = vehicle.cruise = 20
  for (let i = 0; i < 5 * 120; i++) {
    const before = vehicle.speed
    stepTraffic(route, [vehicle], [], clear, timeStep, 21 - light.offset + i * timeStep)
    assert.ok(before - vehicle.speed < 5.5 * timeStep)
  }
  assert.ok(vehicle.speed < 0.01 && vehicle.braking)
  assert.ok(vehicle.distance < line - vehicle.length / 2)
})

test('a full field clears parked players and dense two-way traffic in both directions', () => {
  const controls = [idleControls(), idleControls()] as const
  for (const reverse of [false, true]) {
    const race = makeRace(circuitFor(city.index, reverse), 1, {
      ...defaults,
      mode: reverse ? 'duel' : 'solo',
      opponents: 5,
      duelOpponents: 4,
      weather: reverse ? 'rain' : 'snow',
      time: 'night',
      difficulty: 'hard',
      city: { tour: false, traffic: 'heavy' },
    })
    race.phase = 'racing'
    const rivals = race.cars.slice(race.humans)
    assert.equal(race.cars.length, 6)
    const jolts = rivals.map(() => false)
    let impacts = 0
    while (race.elapsed < 600 && rivals.some((c) => c.finish === null)) {
      stepRace(race, controls)
      rivals.forEach((car, i) => {
        if (car.finish !== null) return
        if (car.jolt > 0.6 && !jolts[i]) impacts++
        jolts[i] = car.jolt > 0.6
      })
    }
    assert.ok(rivals.every((c) => c.finish !== null))
    assert.ok(impacts <= rivals.length * 2, `${impacts} hard impacts in one lap`)
  }
})
