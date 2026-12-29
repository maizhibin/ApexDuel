import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits, grid } from '../src/game/circuit.ts'
import { wallLimit } from '../src/game/dynamics.ts'
import {
  type Controls,
  finishDeadline,
  gear,
  grace,
  idleControls,
  makeRace,
  type Race,
  skipFinish,
  standings,
  stepRace,
  timeStep,
} from '../src/game/race.ts'
import {
  defaults,
  garage,
  isGT,
  isPrototype,
  type Model,
  type Rules,
  speedInBend,
  vehicles,
} from '../src/game/vehicles.ts'

const idle = idleControls()
const gas = { ...idle, gas: true }
const brake = { ...idle, brake: true }

function running(options: Partial<Rules> = {}, track = 0, reversed = false) {
  const r = makeRace(circuitFor(track, reversed), 1, { ...defaults, ...options })
  r.phase = 'racing'
  return r
}
function advance(r: Race, seconds: number, input: Controls = idle, other: Controls = idle) {
  for (let i = 0; i < Math.round(seconds / timeStep); i++) stepRace(r, [input, other])
}

test('the tachometer responds independently before launch and drops at the first upshift', () => {
  for (const model of garage) {
    const race = running({ vehicles: [model, model] })
    race.phase = 'countdown'
    const [a, b] = race.cars
    const idleRpm = b.rpm
    const start = a.distance
    advance(race, 1, gas)
    assert.ok(a.rpm > 0.5 && a.rpm < 0.7)
    assert.equal(b.rpm, idleRpm)
    assert.equal(a.distance, start)
    assert.equal(a.spin, 0)
    advance(race, 0.75, idle, gas)
    assert.ok(a.rpm < idleRpm + 0.01 && b.rpm > 0.5)
    advance(race, 1.25, gas)
    const launch = a.rpm
    assert.equal(a.speed, 0)
    stepRace(race, [gas, idle])
    assert.ok(a.speed > 0 && a.rpm >= launch - 0.01)
    let last = 0
    while (a.gearIndex === 0 && race.elapsed < 5) {
      last = a.rpm
      stepRace(race, [gas, idle])
      assert.ok(a.rpm >= idleRpm && a.rpm <= 1)
    }
    assert.ok(a.gearIndex === 1 && a.shift > 0 && last > 0.98 && a.rpm < 0.7)
  }
})

test('GTs have six gears, P1 and Formula seven, with distinct launches on the same straight', () => {
  const times = new Map<Model, number>()
  for (const model of garage) {
    const r = running({ vehicles: [model, model] })
    const a = r.cars[0]
    assert.equal(gear(a.spec.top, a.spec), isGT(model) ? '6' : '7')
    let shifted = false
    while (a.speed * 3.6 < 100 && r.elapsed < 5) {
      stepRace(r, [gas, idle])
      if (a.shift > 0) shifted = true
    }
    assert.ok(shifted && r.elapsed < 4)
    times.set(model, r.elapsed)
    a.speed = 100 / 3.6
    const start = a.distance
    for (let i = 0; i < 400 && a.speed > 0; i++) stepRace(r, [brake, idle])
    assert.equal(a.speed, 0)
    assert.ok(a.distance - start > 14 && a.distance - start < 26)
  }
  const launches = [...times].sort((a, b) => a[1] - b[1]).map(([model]) => model)
  assert.equal(new Set(times.values()).size, garage.length)
  assert.deepEqual(launches, [
    'formula',
    'nova',
    'orion',
    'gt3r',
    'c8',
    'vela',
    'f296',
    'm720',
    'huracan',
    'r8',
    'lyra',
    'vantage',
    'amg',
    'gtr',
    'rcf',
    'm4',
    'mustang',
  ])
  assert.ok(vehicles.amg.top > vehicles.m4.top)
  assert.ok(speedInBend(vehicles.huracan, 0.01) > speedInBend(vehicles.amg, 0.01))
})

test('braking shares cornering grip', () => {
  for (const model of garage) {
    const r = running({ vehicles: [model, model] })
    const [a, b] = r.cars
    a.speed = b.speed = 50
    advance(r, 0.2, { ...idle, right: true }, { ...brake, right: true })
    assert.ok(b.speed < a.speed && b.lateral < a.lateral)
    assert.ok(a.slip < -0.6 && a.yaw > 0)
  }
})

test('a steering tap leaves a new heading even as wheel angle and slip settle', () => {
  for (const model of garage) {
    const r = running({ vehicles: [model, model] })
    for (const car of r.cars) car.speed = 50
    // A shorter pulse leaves both cars room to settle without hitting a wall.
    advance(r, 0.1, { ...idle, right: true }, { ...brake, right: true })
    const release = r.cars.map((car) => car.yaw)
    advance(r, 1.2)
    for (const car of r.cars) {
      assert.ok(Math.abs(car.slip) < 0.18 && Math.abs(car.yawRate) < 0.01 && Math.abs(car.rack) < 0.01)
      assert.ok(car.yaw > release[car.id] && car.yaw > 0.05, model)
      assert.ok(car.offset > (car.id === 0 ? -2.8 : 2.8) + 0.8)
    }
  }
})

test('dropping a wheel onto grass reduces grip progressively, and each rotated body stays inside its wall', () => {
  for (const model of garage) {
    const r = running({ vehicles: [model, model] })
    const [a, b] = r.cars
    a.speed = b.speed = 46
    a.offset = -8.7
    b.offset = 10
    stepRace(r, [gas, gas])
    assert.ok(a.dirt > 0 && a.dirt < b.dirt && b.dirt <= 1)
    assert.ok(b.speed < a.speed)
    for (let i = 0; i < 220; i++) {
      stepRace(r, [
        { ...gas, left: true },
        { ...gas, right: true },
      ])
      for (const car of r.cars) assert.ok(Math.abs(car.offset) <= wallLimit(car) + 1e-7)
    }
  }
})

test('the moving car in front creates a wake across the lap seam, never in an adjacent lane', () => {
  function follow(lane: number) {
    const r = running({ vehicles: ['m4', 'm4'] })
    const [a, b] = r.cars
    a.offset = 0
    b.offset = lane
    a.distance = r.circuit.length - 20
    a.speed = b.speed = 62
    b.distance = -8
    advance(r, 0.25, gas, gas)
    return { a, b }
  }
  const { a, b } = follow(0)
  const side = follow(3.5)
  assert.ok(a.draft > 0.45 && a.speed > side.a.speed + 0.04)
  assert.equal(b.draft, 0)
  assert.equal(side.a.draft, 0)
  assert.equal(side.b.speed, b.speed)
})

test('mass determines impact velocities and only off-centre collisions impart a yaw impulse', () => {
  function hit(offset: number) {
    const r = running({ vehicles: ['amg', 'formula'] })
    const [a, b] = r.cars
    a.offset = 0
    b.offset = offset
    a.distance = 1
    b.distance = 6
    a.speed = 35
    b.speed = 11
    const free = running({ vehicles: ['amg', 'formula'] })
    free.cars[0].speed = a.speed
    free.cars[1].speed = b.speed
    stepRace(free, [idle, idle])
    stepRace(r, [idle, idle])
    const loss = free.cars[0].speed - a.speed
    const gain = b.speed - free.cars[1].speed
    assert.ok(gain > loss && loss > 0)
    assert.ok(Math.abs(loss * a.spec.mass - gain * b.spec.mass) < 1e-6)
    assert.ok(b.distance - a.distance >= (a.spec.length + b.spec.length) * 0.5)
    return a.yawRate
  }
  assert.equal(hit(0), 0)
  assert.ok(hit(0.6) > 0.5 && hit(-0.6) < -0.5)
})

test('one, three or five opponents fill the selected class and ignore the P2 input slot', () => {
  for (const model of garage)
    for (const opponents of [1, 3, 5] as const) {
      const r = running({ mode: 'solo', vehicles: [model, 'formula'], opponents })
      assert.equal(r.humans, 1)
      assert.equal(r.cars.length, 1 + opponents)
      assert.equal(r.cars[0].model, model)
      assert.ok(r.cars.every((c) => (c.model === 'formula') === (model === 'formula')))
      assert.ok(r.cars.every((c) => isPrototype(c.model) === isPrototype(model)))
      if (isGT(model)) assert.equal(new Set(r.cars.map((a) => a.model)).size, opponents + 1)
      advance(r, 0.1, idle, gas)
      assert.ok(r.cars.every((c) => c.speed === 0))
      advance(r, 3, idle, brake)
      assert.ok(r.cars.slice(1).every((c) => c.speed > 10))
      assert.equal(r.cars[0].distance, grid)
    }
})

test('AI leaves room for a stationary car until the pass is complete', () => {
  for (const spacing of [40, 75, 110, 135]) {
    const r = running({ mode: 'solo', opponents: 1 })
    const [player, cpu] = r.cars
    player.distance = 50
    cpu.distance = player.distance - spacing
    cpu.offset = player.offset = 0
    cpu.speed = 34
    r.elapsed = 5
    for (let i = 0; i < 720 && cpu.distance < 80; i++) {
      stepRace(r, [idle, idle])
      assert.equal(player.jolt, 0)
    }
    assert.ok(cpu.distance > player.distance + 20)
    assert.equal(player.speed, 0)
  }
})

test('AI brakes and finishes each layout in both directions, with faster laps at higher levels', () => {
  for (const index of circuits.keys())
    for (const reversed of [false, true]) {
      let previous = Infinity
      for (const difficulty of ['easy', 'normal', 'hard'] as const) {
        const r = running({ mode: 'solo', opponents: 1, difficulty }, index, reversed)
        const ai = r.cars[1]
        let braked = false
        const budget = Math.max(140, r.circuit.length / 17)
        while (ai.finish === null && r.elapsed < budget) {
          stepRace(r, [idle, idle])
          if (ai.braking) braked = true
        }
        assert.ok(
          braked && ai.finish !== null && ai.finish < previous,
          `${r.circuit.name} · ${reversed ? 'reverse' : 'forward'} · ${difficulty} · ${ai.finish}s (previous: ${previous})`,
        )
        previous = ai.finish
        assert.deepEqual(ai.lapTimes, [ai.finish])
      }
    }
})

test('a solo winner can watch the field close in, finish and lock its times', () => {
  const r = running({ mode: 'solo', opponents: 3 })
  for (const car of r.cars) {
    car.speed = 34
    car.distance = r.circuit.length - (0.1 + car.id * 35)
  }
  const [player, second] = r.cars
  stepRace(r, [gas, idle])
  assert.equal(r.phase, 'racing')
  assert.equal(r.firstFinish, player.finish)
  assert.ok(player.finish)
  const pending = second.distance
  const deadline = finishDeadline(r)
  assert.equal(deadline, player.finish + 30)
  advance(r, 0.5)
  assert.ok(second.distance > pending && second.finish === null)
  advance(r, 1)
  assert.ok(second.finish && second.finish > player.finish)
  assert.equal(r.phase, 'racing')
  assert.equal(finishDeadline(r), deadline)
  const time = second.finish
  advance(r, 5)
  assert.equal(r.phase, 'finished')
  assert.equal(r.ending, 'all')
  assert.equal(second.finish, time)
  assert.ok(r.cars.every((c) => c.finish !== null) && r.elapsed < deadline)
})

test('an AI win closes a solo race at exactly 30 seconds and leaves a stationary player unclassified', () => {
  const r = running({ mode: 'solo', opponents: 5 }, 1)
  assert.equal(finishDeadline(r), Infinity)
  assert.equal(skipFinish(r), false)
  advance(r, 75 + grace)
  assert.ok(r.cars.slice(1).every((c) => c.finish !== null))
  assert.equal(r.cars[0].finish, null)
  assert.equal(r.phase, 'finished')
  assert.equal(r.ending, 'timeout')
  assert.ok(r.firstFinish)
  assert.equal(r.elapsed, r.firstFinish + 30)
  assert.equal(standings(r).at(-1), r.cars[0])
  assert.equal(skipFinish(r), false)
  assert.equal(r.ending, 'timeout')
})

test('split-screen keeps two independent player slots and matches AI classes in pairs', () => {
  for (const first of garage)
    for (const second of garage)
      for (const count of [0, 2, 4] as const) {
        const r = running({ vehicles: [first, second], duelOpponents: count })
        assert.equal(r.humans, 2)
        assert.equal(r.cars.length, 2 + count)
        assert.deepEqual(
          r.cars.slice(0, 2).map((c) => c.model),
          [first, second],
        )
        for (const rival of r.cars.slice(2)) {
          assert.equal(rival.model === 'formula', r.cars[rival.id % 2].model === 'formula')
          assert.equal(isPrototype(rival.model), isPrototype(r.cars[rival.id % 2].model))
        }
        advance(r, 1, brake, gas)
        assert.ok(r.cars[0].speed < 0 && r.cars[1].speed > 0)
        assert.ok(r.cars.slice(2).every((c) => c.speed > 0))
      }
})

test('the first AI crossing starts the only deadline even if a human finishes later in split screen', () => {
  const r = running({ duelOpponents: 4 }, 1)
  const [a, b, c] = r.cars
  c.distance = r.circuit.length - 0.01
  c.speed = 24
  advance(r, 20)
  assert.equal(r.phase, 'racing')
  assert.equal(standings(r)[0], c)
  assert.ok(c.finish)
  b.distance = r.circuit.length - 0.01
  b.speed = 28
  advance(r, 10)
  assert.equal(r.phase, 'racing')
  assert.ok(b.finish !== null)
  stepRace(r, [idle, idle])
  assert.equal(r.phase, 'finished')
  assert.equal(r.elapsed, c.finish + 30)
  assert.equal(a.finish, null)
  assert.equal(standings(r)[0], c)
})

test('both humans can watch AI or skip the countdown, freezing the standings without invented finishes', () => {
  const r = running({ duelOpponents: 2 })
  const [a, b, rival] = r.cars
  a.distance = b.distance = r.circuit.length - 0.03
  a.speed = 22
  b.speed = 25
  stepRace(r, [gas, gas])
  assert.equal(r.phase, 'racing')
  assert.deepEqual(standings(r).slice(0, 2), [b, a])
  assert.ok(b.finish && finishDeadline(r) === b.finish + 30)
  advance(r, 2)
  assert.ok(rival.distance > grid)
  assert.ok(skipFinish(r))
  assert.equal(r.ending, 'skipped')
  assert.equal(r.phase, 'finished')
  const time = r.elapsed
  const positions = JSON.stringify(r.cars)
  advance(r, 5)
  assert.equal(r.elapsed, time)
  assert.equal(JSON.stringify(r.cars), positions)
  assert.ok(r.cars.slice(2).every((c) => c.finish === null))
  assert.equal(skipFinish(r), false)
})

test('AI choose separate gaps when lapping two parked players side by side', () => {
  const r = makeRace(circuits[1], 3, { ...defaults, duelOpponents: 4, difficulty: 'easy' })
  r.phase = 'racing'
  let minSpeed = Infinity
  const rivals = r.cars.slice(2)
  while (r.elapsed < 160 && rivals.some((car) => car.finish === null)) {
    stepRace(r, [idle, idle])
    if (r.elapsed > 7)
      for (const car of rivals) if (car.finish === null) minSpeed = Math.min(minSpeed, car.speed)
  }
  assert.ok(rivals.every((car) => car.lapTimes.length === 3))
  assert.ok(minSpeed > 10)
  assert.equal(r.cars[0].distance, grid)
  assert.equal(r.cars[1].distance, grid)
})
