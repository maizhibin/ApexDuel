import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asphaltEdge, barrier, circuitFor, circuits, grid, wrap } from '../src/game/circuit.ts'
import {
  type Controls,
  formatTime,
  gear,
  grace,
  idleControls,
  makeRace,
  type Race,
  standings,
  stepRace,
  timeStep,
} from '../src/game/race.ts'
import { speedInBend } from '../src/game/vehicles.ts'

const idle = idleControls()
const gas = { ...idle, gas: true }
const routes = circuits.flatMap((c) => [c, circuitFor(c.index, true)])
function advance(race: Race, seconds: number, p1: Controls = idle, p2: Controls = idle) {
  for (let i = 0; i < Math.round(seconds / timeStep); i++) stepRace(race, [p1, p2])
}
function running(laps = 1, track = 0) {
  const race = makeRace(circuits[track], laps)
  race.phase = 'racing'
  return race
}

test('every layout closes smoothly with continuous, correctly oriented lanes', () => {
  for (const circuit of routes) {
    const { at, length } = circuit
    for (const d of [-length * 5, 0, length, 7 * length]) {
      const p = at(d)
      assert.ok(Math.abs(p.x) < 0.00001 && Math.abs(p.z) < 0.00001)
      assert.ok(Math.abs(p.tx) < 0.00001 && p.tz < -0.999)
    }
    for (let i = 0; i < length; i++) {
      const a = at(i),
        b = at(i + 1)
      const dh = circuit.surveyed ? a.height - b.height : 0
      assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z, dh) - 1) < 0.004)
      // Rettifilo and Shanghai T14 have centreline radii below 12 metres.
      const limit = circuit.series === 'f1' ? 0.096 : circuit.series === 'ring' ? 0.05 : 0.024
      assert.ok(Math.abs(a.bend) < limit)
      assert.ok(Math.abs(Math.hypot(a.tx, a.tz) - 1) < 0.001)
      const right = at(i, barrier)
      assert.ok(Math.abs(Math.hypot(a.x - right.x, a.z - right.z) - barrier) < 0.005)
    }
    assert.ok(at(grid, -2.8).x < 0)
    assert.ok(at(grid, 2.8).x > 0)
    assert.equal(wrap(-4, length), length - 4)
  }
})

test('the grid and three-second countdown lock starts even with both throttles held', () => {
  const r = makeRace(circuits[0], 3)
  advance(r, 1, gas, gas)
  assert.equal(r.cars[0].distance, grid)
  r.phase = 'countdown'
  advance(r, 3 - timeStep, gas, gas)
  assert.equal(r.phase, 'countdown')
  stepRace(r, [gas, gas])
  assert.equal(r.phase, 'racing')
  for (const car of r.cars) {
    assert.equal(car.distance, grid)
    assert.equal(car.speed, 0)
  }
  assert.equal(r.elapsed, 0)
  advance(r, 3.5, gas, gas)
  for (const car of r.cars) {
    assert.ok(car.distance > 0)
    assert.equal(car.lapTimes.length, 0)
  }
  assert.equal(r.cars[0].speed, r.cars[1].speed)
})

test('throttle, steering, braking and reversing are independent for each player', () => {
  const r = running()
  const [a, b] = r.cars
  advance(r, 1, { ...gas, left: true }, idle)
  assert.ok(a.offset < -3 && a.speed > 10)
  assert.equal(b.speed, 0)
  assert.equal(b.offset, 2.8)
  advance(r, 0.38, { ...idle, brake: true }, { ...gas, right: true })
  assert.ok(a.braking && a.speed < 5 && b.speed > 4)
  advance(r, 0.8, { ...idle, brake: true }, gas)
  assert.equal(gear(a.speed), 'R')
  assert.ok(b.offset > 2.8)
  assert.ok(gear(b.speed) !== 'R')
  advance(r, 4, idle, idle)
  assert.equal(a.speed, 0)
})

test('driving off the asphalt costs speed and walls keep both cars inside', () => {
  for (const id of [0, 1]) {
    const r = running()
    const car = r.cars[id]
    const dir = id === 0 ? -1 : 1
    car.speed = 56
    car.offset = dir * (asphaltEdge + 1.5)
    r.cars[1 - id].speed = 56
    advance(r, 0.6, gas, gas)
    assert.ok(car.speed + 6 < r.cars[1 - id].speed)
    const controls = { ...gas, left: id === 0, right: id === 1 }
    let hit = false
    for (let i = 0; i < 360; i++) {
      stepRace(r, id === 0 ? [controls, idle] : [idle, controls])
      if (car.jolt > 0.35) hit = true
      assert.ok(Math.abs(car.offset) < barrier - 1)
    }
    assert.ok(hit)
  }
})

test('vehicle contact prevents overlap on a straight and across the start line', () => {
  for (const lap of [0, 1]) {
    const r = running(3)
    const [a, b] = r.cars
    a.distance = lap * r.circuit.length - 1
    b.distance = 4.01
    a.speed = 72
    b.speed = 14
    a.offset = b.offset = 1
    stepRace(r, [gas, idle])
    assert.ok(a.speed < 55 && b.speed > 30)
    assert.ok(b.distance - a.distance + lap * r.circuit.length >= 4.97)
  }
  const r = running()
  advance(r, 2, { ...gas, right: true }, { ...gas, left: true })
  assert.ok(r.cars[1].offset - r.cars[0].offset >= 2.13)
  assert.ok(Math.abs(r.cars[0].speed - r.cars[1].speed) < 0.001)
})

test('a reverse crossing cannot count twice or shorten the next lap', () => {
  const r = running(2)
  const a = r.cars[0]
  a.distance = r.circuit.length - 0.1
  a.speed = 28
  r.elapsed = 32
  advance(r, 0.1, gas)
  assert.equal(a.lapTimes.length, 1)
  assert.ok(a.lastCrossing > 32 && a.lastCrossing < 32 + timeStep)
  const lapTime = a.lastCrossing
  a.speed = -12
  advance(r, 0.6, { ...idle, brake: true })
  assert.ok(a.distance < r.circuit.length)
  advance(r, 2, gas)
  assert.ok(a.distance > r.circuit.length)
  assert.equal(a.lapTimes.length, 1)
  assert.equal(a.lastCrossing, lapTime)
  assert.equal(a.finish, null)
  a.distance = 2 * r.circuit.length - 0.01
  stepRace(r, [gas, idle])
  assert.equal(a.lapTimes.length, 2)
  assert.equal(a.finish, a.lapTimes[0] + a.lapTimes[1])
})

test('a photo finish is ordered by actual crossing time within a physics step', () => {
  const r = running()
  const [a, b] = r.cars
  a.distance = r.circuit.length - 0.18
  b.distance = r.circuit.length - 0.08
  a.speed = b.speed = 54
  r.elapsed = 45.3
  stepRace(r, [gas, gas])
  assert.equal(r.phase, 'finished')
  assert.equal(r.firstFinish, b.finish)
  assert.equal(standings(r)[0].id, 1)
  assert.ok(a.finish !== null && b.finish !== null && a.finish > b.finish)
  const finished = JSON.stringify(r.cars)
  advance(r, 1, gas, gas)
  assert.equal(JSON.stringify(r.cars), finished)
})

test('the second car has a limited window to finish, with no fake finishing time', () => {
  const r = running()
  r.cars[0].speed = 42
  r.cars[0].distance = r.circuit.length - 0.06
  advance(r, grace, gas)
  assert.equal(r.phase, 'racing')
  assert.ok(r.firstFinish)
  advance(r, 0.04, gas)
  assert.equal(r.phase, 'finished')
  assert.equal(r.cars[1].finish, null)
})

test('the grace period ends between simulation ticks, even if the next tick would cross the line', () => {
  for (const remaining of [0.04, 0.23]) {
    const r = running()
    const [first, second] = r.cars
    r.elapsed = 47.004
    first.distance = r.circuit.length - 0.2
    first.speed = 40
    stepRace(r, [gas, gas])
    assert.ok(r.firstFinish !== null)
    const deadline = r.firstFinish + grace
    r.elapsed = deadline - 0.002
    second.distance = r.circuit.length - remaining
    second.speed = 40
    stepRace(r, [gas, gas])
    assert.equal(r.phase, 'finished')
    if (remaining < 0.08) {
      assert.ok(second.finish !== null && second.finish < deadline)
    } else {
      assert.equal(second.finish, null)
      assert.equal(second.lapTimes.length, 0)
    }
    assert.equal(r.elapsed, deadline)
  }
})

test('all circuits allow a full three-lap race and reward braking and steering', () => {
  for (const c of routes) {
    const r = makeRace(c, 3)
    r.phase = 'racing'
    const a = r.cars[0]
    // One player follows the bend, the other holds the accelerator.
    const timeScale = Math.max(1, c.length / 2300)
    const interval = 0.1
    for (let i = 0; i < (220 * timeScale) / interval && r.phase === 'racing'; i++) {
      const { speed, distance, offset, slip, yaw } = a
      // A two-point preview misses short chicanes. Leave 200 ms to react,
      // then allow 15 m/s² for braking on the way to each upcoming bend.
      let target = a.spec.top
      for (let j = 0; j <= 23; j++) {
        const room = speed * j * interval
        const bend = c.at(distance + speed * 0.2 + room).bend
        const corner = speedInBend(a.spec, Math.abs(bend), 0.87)
        target = Math.min(target, Math.sqrt(corner ** 2 + 2 * 15 * room))
      }
      const curve = c.at(distance + speed * 0.22).bend
      const heading = yaw + Math.atan2(slip, Math.max(8, speed))
      const steer =
        0.4 * curve * speed - (5 * offset) / Math.max(speed, 20) - 4.6 * heading - 0.21 * a.steer
      advance(
        r,
        interval,
        {
          gas: speed < target + 0.5,
          brake: speed > target + 3,
          left: steer < -0.12,
          right: steer > 0.12,
        },
        gas,
      )
    }
    const where = `${c.name} ${c.reversed ? 'reverse' : 'forward'} · ${a.lapTimes.join(' / ')}`
    assert.equal(r.phase, 'finished', where)
    assert.equal(a.lapTimes.length, 3, where)
    assert.ok(a.finish !== null && a.finish < 170 * timeScale, where)
    assert.equal(standings(r)[0].id, 0, where)
    assert.ok(
      a.lapTimes.every((t) => t > c.length / 100),
      where,
    )
  }
})

test('race timing is stable at minute boundaries', () => {
  assert.equal(formatTime(0), '00:00.000')
  assert.equal(formatTime(59.9996), '01:00.000')
  assert.equal(formatTime(75.1203), '01:15.120')
})

test('contact clears the rear tyres when the two cars steer apart at an angle', () => {
  const r = running()
  const [a, b] = r.cars
  a.yaw = -0.17
  b.yaw = 0.17
  a.offset = -1.08
  b.offset = 1.08
  stepRace(r, [idle, idle])
  const rearOutside = (offset: number, yaw: number, side: number) =>
    offset - 1.64 * Math.sin(yaw) + side * 1.063 * Math.cos(yaw)
  assert.ok(rearOutside(a.offset, a.yaw, 1) <= rearOutside(b.offset, b.yaw, -1))
})

test('contact on the inside of a bend preserves enough space for both wings', () => {
  const r = running()
  const [a, b] = r.cars
  a.distance = 245
  b.distance = 250
  a.offset = b.offset = 6.2
  stepRace(r, [idle, idle])
  const p = r.circuit.at(a.distance, a.offset)
  const q = r.circuit.at(b.distance, b.offset)
  assert.ok(Math.hypot(q.x - p.x, q.z - p.z) >= 5)
})
