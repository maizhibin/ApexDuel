import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Circuit, circuitFor, circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { idleControls, makeRace, timeStep } from '../src/game/race.ts'

const idle = idleControls()
const across = Math.PI / 2

function start(c: Circuit, distance: number, yaw: number, speed = 24) {
  const car = makeRace(c, 1).cars[0]
  return Object.assign(car, { distance, offset: 0, yaw, speed })
}

test('turning across a hill or a bank rotates the downhill pull without weakening it', () => {
  for (const [index, at] of [
    [1, 231],
    [1, 560],
    [1, 1140],
    [2, 900],
  ]) {
    for (const dir of [1, -1]) {
      const c = circuitFor(index, dir < 0)
      const distance = at * dir
      const p = c.at(distance)
      // Opposite headings have the same drag and scrub. Their difference
      // isolates gravity without depending on a specific engine or tyre.
      const coast = (yaw: number) => {
        const car = start(c, distance, yaw)
        drive(c, car, idle, timeStep)
        return car
      }
      for (const yaw of [0, -0.4, 0.7, across, -across, Math.PI + 0.3]) {
        const a = coast(yaw)
        const b = coast(yaw + Math.PI)
        const forward = (a.speed - b.speed) / (2 * timeStep)
        const right = (a.slip - b.slip) / (2 * timeStep)
        const along = forward * Math.cos(yaw) - right * Math.sin(yaw)
        const side = forward * Math.sin(yaw) + right * Math.cos(yaw)
        const where = `${c.name} at ${distance} m, yaw ${yaw}`
        assert.ok(Math.abs(along + 9.81 * Math.sin(Math.atan(p.grade))) < 1e-8, where)
        assert.ok(Math.abs(side + 9.81 * Math.sin(Math.atan(p.bank ?? 0))) < 1e-8, where)
      }
    }
  }
})

test('only speed along the course loads the tyres on a bend or unloads them over a crest', () => {
  const ring = circuits.find((c) => c.series === 'ring')
  assert.ok(ring)
  for (const [c, distance, sign] of [
    [circuits[1], 231, 1],
    [ring, 15748, -1],
  ] as const) {
    // Remove the curvature but preserve the exact bank and grade.
    const plane = { ...c, at: (d: number, x?: number) => ({ ...c.at(d, x), bend: 0, vertical: 0 }) }
    const brakingGain = (yaw: number, slip = 0) => {
      const brake = (course: Circuit) => {
        const car = start(course, distance, yaw)
        car.slip = slip
        drive(course, car, { ...idle, brake: true }, timeStep)
        return car.speed
      }
      return (sign * (brake(plane) - brake(c))) / timeStep
    }
    const full = brakingGain(0)
    assert.ok(full > 1)
    assert.ok(Math.abs(brakingGain(across / 2) - full / 2) < 1e-8)
    assert.ok(Math.abs(brakingGain(across)) < 1e-8)
    // At this angle the 8 m/s sideways slide cancels all along-track travel.
    assert.ok(Math.abs(brakingGain(Math.atan2(24, 8), 8)) < 1e-8)
  }
})

test('crossing the steep bank downhill gains speed compared with going uphill in either gear', () => {
  for (const dir of [1, -1]) {
    const c = circuitFor(1, dir < 0)
    for (const speed of [-6, 6]) {
      const coast = (side: number) => {
        const car = start(c, dir * 231, dir * side * Math.sign(speed) * across, speed)
        for (let i = 0; i < 0.25 / timeStep; i++) drive(c, car, idle, timeStep)
        return Math.abs(car.speed)
      }
      assert.ok(coast(1) - coast(-1) > 1.4)
    }
  }
})

test('a bank pulls a rolling car sideways without turning centred wheels or moving a parked car', () => {
  for (const dir of [1, -1]) {
    const c = circuitFor(1, dir < 0)
    const moving = start(c, dir * 231, 0)
    const parked = start(c, dir * 231, dir * across, 0)
    for (let i = 0; i < 0.3 / timeStep; i++) {
      drive(c, moving, idle, timeStep)
      drive(c, parked, idle, timeStep)
      assert.equal(moving.yawRate, 0)
      assert.equal(parked.speed, 0)
      assert.equal(parked.slip, 0)
    }
    assert.ok(moving.slip * dir > 0.1)
  }
})
