import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asphaltEdge, circuits } from '../src/game/circuit.ts'
import { combustion, finishEffects, menuSample, sampleRate } from '../src/game/engine-samples.ts'
import { makeRace } from '../src/game/race.ts'
import { conditions } from '../src/game/setup.ts'
import { engineMix, impact, kerbContact, rival, roadMix } from '../src/game/sound-mix.ts'
import { defaults, garage, vehicles } from '../src/game/vehicles.ts'

const track = circuits[0]
const dry = conditions('clear', 'day', 0)

test('menu foley is short, reproducible and leaves headroom for the race mix', () => {
  const durations = new Set<number>()
  for (const name of ['tick', 'select', 'forward', 'back', 'confirm', 'start'] as const) {
    const sample = menuSample(name)
    assert.deepEqual(sample, menuSample(name))
    assert.ok(sample.length <= sampleRate * 0.27)
    assert.equal(sample[0], 0)
    assert.equal(sample.at(-1), 0)
    assert.ok(sample.every((x) => Math.abs(x) < 0.4))
    assert.ok(sample.some((x) => Math.abs(x) > 0.06))
    durations.add(sample.length)
  }
  assert.equal(durations.size, 6)
})

test('the finish pass and three shell reports have finite stereo headroom and silent edges', () => {
  const left = finishEffects(-1)
  const right = finishEffects(1)
  const power = (a: Float32Array, t: number) => {
    let sum = 0
    for (let i = Math.round(t * sampleRate); i < Math.round((t + 0.055) * sampleRate); i++)
      sum += a[i] ** 2
    return sum
  }
  for (const channel of [left, right]) {
    assert.ok(channel.every((x) => Math.abs(x) < 0.95))
    assert.equal(Math.abs(channel[0]) + Math.abs(channel.at(-1) as number), 0)
    for (const t of [0.65, 1.5, 1.67, 1.85]) assert.ok(power(channel, t) > power(channel, 0.08) * 6)
  }
  assert.ok(power(left, 1.5) > power(right, 1.5))
  assert.ok(power(right, 1.67) > power(left, 1.67))
})

test('all engines have complete four-stroke cycles, a firing component and a usable mono sum', () => {
  for (const model of garage) {
    const spec = vehicles[model]
    const {
      exhaust: [left, right],
      intake,
    } = combustion(spec)
    const n = left.length
    assert.equal(n, right.length)
    assert.equal(n, intake.length)
    const cycles = (spec.redline * n) / (sampleRate * 120)
    assert.ok(Math.abs(cycles - Math.round(cycles)) < 0.003, model)
    const fires = Math.round(cycles) * spec.cylinders
    let mean = 0
    let energy = 0
    let real = 0
    let imag = 0
    for (let i = 0; i < n; i++) {
      const mono = (left[i] + right[i]) * 0.5
      const phase = (2 * Math.PI * fires * i) / n
      mean += mono
      energy += mono * mono
      real += mono * Math.cos(phase)
      imag += mono * Math.sin(phase)
      assert.ok(Number.isFinite(intake[i]))
    }
    assert.ok(Math.abs(mean / n) < 0.00001, model)
    assert.ok(Math.sqrt(energy / n) > 0.15 && Math.sqrt(energy / n) < 0.23, model)
    assert.ok(Math.hypot(real, imag) / n > 0.01, model)
  }
})

test('load, torque cut, rev matching and camera move different parts of the mix', () => {
  const car = makeRace(track, 1, defaults).cars[0]
  Object.assign(car, { speed: 46, rpm: 0.86 })
  const coast = engineMix(car, 'chase', 0, 0)
  const blip = engineMix(car, 'chase', 0, 1)
  car.throttle = 1
  const full = engineMix(car, 'chase', 0, 0)
  assert.ok(full.exhaust > coast.exhaust && full.intake > coast.intake)
  assert.ok(blip.rate > coast.rate && blip.exhaust > coast.exhaust)
  const dash = engineMix(car, 'cockpit', 0, 0)
  const glass = engineMix(car, 'windshield', 0, 0)
  assert.ok(dash.exhaustHz < glass.exhaustHz && glass.exhaustHz < full.exhaustHz)
  assert.ok(roadMix(car, 'cockpit', dry, 0).gearbox > roadMix(car, 'chase', dry, 0).gearbox)
  assert.ok(roadMix(car, 'bumper', dry, 0).wind > roadMix(car, 'cockpit', dry, 0).wind)
  car.shift = 0.06
  assert.ok(engineMix(car, 'chase', 0, 0).exhaust < full.exhaust * 0.5)
  const open = makeRace(track, 1).cars[0]
  open.speed = 55
  assert.equal(roadMix(open, 'cockpit', dry, 0).wind, roadMix(open, 'chase', dry, 0).wind)
})

test('kerbs use both axles and never trigger an impact from edge vibration alone', () => {
  const car = makeRace(track, 1, defaults).cars[0]
  car.speed = 80
  car.jolt = car.speed * 0.003
  for (const side of [-1, 1]) {
    car.offset = side * (asphaltEdge - 0.4)
    assert.equal(kerbContact(car), 1)
    assert.equal(impact(car, 0), 0)
    car.yaw = side * 0.4
    assert.ok(kerbContact(car) < 1)
    car.yaw = 0
    car.offset = side * (asphaltEdge + 1.25)
    assert.equal(kerbContact(car), 1)
  }
  car.offset = 0
  assert.equal(kerbContact(car), 0)
  car.jolt = 0.83
  assert.ok(impact(car, 0) > 0)
  assert.equal(impact(car, 0.94), 0)
})

test('surface feedback follows braking, sideslip, rain and lingering standing water', () => {
  const car = makeRace(track, 1, defaults).cars[0]
  const wet = conditions('showers', 'night', 44)
  assert.ok(wet.rain === 0 && wet.water > 0)
  const mix = () => roadMix(car, 'chase', dry, 0)
  Object.assign(car, { braking: true, pedal: -1, abs: 1 })
  assert.equal(mix().slip, 0)
  assert.equal(roadMix(car, 'chase', wet, 0).spray, 0)
  car.speed = 48
  assert.ok(mix().slip > 0)
  assert.ok(roadMix(car, 'chase', wet, 0).spray > mix().spray)
  Object.assign(car, { braking: false, abs: 0, skid: 0.87 })
  const corner = mix().slip
  car.slip = 8
  assert.ok(mix().slip > corner * 2)
  assert.ok(roadMix(car, 'chase', wet, 0).slip < mix().slip)
})

test('opponent selection spans the finish line and allows a car to run alone', () => {
  const race = makeRace(track, 1, { ...defaults, mode: 'solo', opponents: 3 })
  const [player, passing, adjacent, finished] = race.cars
  player.distance = 2
  player.speed = 38
  passing.distance = track.length - 3
  passing.speed = 62
  passing.offset = 0
  adjacent.distance = 8.1
  finished.finish = 65
  finished.distance = 2
  const behind = rival(race)
  assert.ok(behind && behind.car === passing && behind.doppler > 1 && behind.pan > 0)
  adjacent.distance = 7.5
  assert.equal(rival(race, passing)?.car, passing)
  passing.distance = track.length + 6
  assert.ok((rival(race)?.doppler ?? 1) < 1)
  passing.finish = 68
  adjacent.distance = 107
  assert.equal(rival(race), undefined)
  race.cars.length = 1
  assert.equal(rival(race), undefined)
})
