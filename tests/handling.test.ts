import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits, clamp, grid, wrap } from '../src/game/circuit.ts'
import { drive, maxTurnRate } from '../src/game/dynamics.ts'
import { drivingInput, readPad, settingsFor, standard } from '../src/game/gamepad.ts'
import { type Car, idleControls, makeRace, timeStep } from '../src/game/race.ts'
import { racingLine } from '../src/game/racing-line.ts'
import type { Weather } from '../src/game/setup.ts'
import { defaults, garage, gearIndex, type Model } from '../src/game/vehicles.ts'

const track = circuits[0]
function straight(model: Model, speed: number, weather: Weather = 'clear') {
  const car = makeRace(track, 1, { ...defaults, vehicles: [model, model], weather }).cars[0]
  car.speed = speed
  car.offset = 0
  return car
}

function acceleration(car: Car, pedal: number) {
  const v = car.speed
  drive(track, car, { ...idleControls(), pedal }, timeStep)
  return (car.speed - v) / timeStep
}

test('brushing the brake never accelerates a coasting car, and throttle pick-up is continuous', () => {
  for (const model of garage) {
    for (const weather of ['clear', 'rain', 'snow'] as const) {
      const car = straight(model, 0, weather)
      for (const speed of [8, 100 / 3.6, 200 / 3.6]) {
        let previous = -Infinity
        for (const p of [-1, -0.8, -0.5, -0.2, -0.01, -0.001, 0, 0.001, 0.01, 0.2, 0.5, 0.8, 1]) {
          Object.assign(car, {
            speed,
            distance: grid,
            accel: 0,
            shift: 0,
            gearIndex: gearIndex(car.spec, speed),
          })
          const next = acceleration(car, p)
          assert.ok(
            p > 0.5 ? next >= previous : next > previous,
            `${model} ${weather} at ${speed} m/s, ${p}: ${previous} → ${next}`,
          )
          if (p === 0 || p === 0.001) assert.ok(next - previous < 0.08)
          previous = next
        }
      }
    }
  }
})

function apply(car: Car, ticks: number, axis: number, pedal = 0, pad = true, blockReverse = false) {
  for (let i = 0; i < ticks; i++) {
    car.distance = grid
    drive(track, car, { ...idleControls(), axis, pedal, pad, blockReverse }, timeStep)
  }
}

test('progressive pad steering is fine at speed, reaches full lock and crosses centre quickly', () => {
  for (const model of garage) {
    const slow = straight(model, 6)
    const fast = straight(model, 62)
    const full = straight(model, 0)
    apply(slow, 30, 0.32)
    apply(fast, 30, 0.32)
    apply(full, 80, 1)
    assert.ok(slow.steer > 0.3 && fast.steer < 0.255 && fast.steer > 0.2, model)
    assert.ok(full.steer > 0.99 && full.rack > 0.5)
    apply(fast, 6, -0.65)
    assert.ok(fast.steer < -0.15)
    apply(fast, 20, 0)
    assert.ok(Math.abs(fast.steer) < 0.02 && Math.abs(fast.rack) < 0.04)
  }
})

test('stopping on LT gives a neutral hold, overlap cancels reverse and tiny RT inputs cannot roll backwards', () => {
  for (const model of garage) {
    const car = straight(model, 0)
    apply(car, 60, 0, 0.002)
    assert.equal(car.speed, 0)
    apply(car, 120, 0, 1)
    assert.ok(car.speed > 6)
    apply(car, 175, 0, -1, true, true)
    assert.equal(car.speed, 0)
    apply(car, 28, 0, -1)
    assert.equal(car.speed, 0)
    apply(car, 100, 0, -0.1)
    assert.equal(car.speed, 0)
    apply(car, 65, 0, -0.8)
    assert.ok(car.speed < -0.5)
    apply(car, 35, 0, 1)
    assert.ok(car.speed > 0)
  }
})

test('brake and traction feedback comes from tyre limits and trails off with pedal pressure', () => {
  const car = straight('m4', 40)
  apply(car, 15, 0, -0.12)
  assert.equal(car.abs, 0)
  apply(car, 15, 0, -1)
  assert.ok(car.abs > 0.2)
  apply(car, 2, 0, 0)
  assert.equal(car.abs, 0)
  assert.equal(car.pedal, 0)
  const launch = straight('m4', 8, 'snow')
  apply(launch, 30, 0.2, 1)
  assert.ok(launch.tc > 0.1)
  apply(launch, 30, 0, 0.17)
  assert.equal(launch.tc, 0)
})

test('a moderate pad steering pulse settles on the recommended dry, wet and winter tyres', () => {
  for (const weather of ['clear', 'rain', 'snow'] as const)
    for (const model of garage) {
      const car = straight(model, 42, weather)
      apply(car, 38, 0.52, -0.28)
      apply(car, 20, -0.32, 0.15)
      apply(car, 175, 0, 0.26)
      assert.ok(Math.abs(car.offset) < 4 && Math.abs(car.yaw) < 0.01, `${model} ${weather}`)
      assert.ok(Math.abs(car.slip) < 0.15 && Math.abs(car.rack) < 0.01)
    }
})

// Exercise the complete analog path at 20 samples/s, including a short hold
// between readings. Both triggers follow the same visual cues as the player.
test('all standard gamepad setups can follow the line in both directions through dry, wet and snow laps', () => {
  const options = settingsFor()
  const pad = {
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
  }
  for (const c of circuits.flatMap((c) => [c, circuitFor(c.index, true)])) {
    const { path, forCar } = racingLine(c)
    for (const weather of ['clear', 'rain', 'snow'] as const)
      for (const model of garage) {
        const car = makeRace(c, 1, { ...defaults, vehicles: [model, model], weather }).cars[0]
        const where = `${model} ${weather} ${c.name} ${c.reversed ? 'reverse' : 'forward'}`
        let margin = Infinity
        for (let i = 0; car.distance < c.length && i < Math.max(3000, (c.length * 20) / 14); i++) {
          const { speed, distance, offset, yaw, slip } = car
          const { urgency } = forCar(car, c.length - distance)
          const target = path[Math.floor(wrap(distance + speed * 0.45, c.length) / c.step)]
          // Build up the lateral target gradually, then unwind while still approaching the line.
          const tracking = clamp((target.offset - offset) * 1.6, -10, 10) * clamp(speed / 35, 0, 1)
          const v = Math.max(speed, 12)
          const lateral = clamp(tracking, -0.18 * v, 0.18 * v)
          const heading = yaw + Math.atan2(slip, v)
          const slow = clamp((34 - speed) / 12, 0, 1)
          const unwind =
            slow *
            (2.7 * heading + 0.55 * (car.yawRate - c.at(distance).bend * speed) + 0.48 * car.steer)
          const bend = c.at(distance + speed * 0.18).bend
          const demand = clamp(
            (bend * speed * 0.4 + (5 * lateral) / v - heading * 3.5 - car.steer * 0.22 - unwind) /
              maxTurnRate(speed),
            -1,
            1,
          )
          pad.axes[0] = Math.sign(demand) * Math.abs(demand) ** 0.65
          pad.buttons[7].value = clamp(1.1 - 2.09 * urgency, 0, 1)
          pad.buttons[6].value = clamp((urgency - 0.52) * 2.1, 0, 1)
          const controls = drivingInput(readPad(pad, standard, options), false)
          for (let j = 0; j < 6; j++) {
            drive(c, car, controls, timeStep)
            margin = Math.min(margin, car.roadEdge - Math.abs(car.offset))
            if (margin <= 0) assert.fail(`${where} at ${distance} m`)
          }
        }
        assert.ok(car.distance >= c.length && margin > 0, where)
      }
  }
})
