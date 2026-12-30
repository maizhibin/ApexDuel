import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeAI } from '../src/game/ai.ts'
import { racecraft } from '../src/game/ai-traffic.ts'
import { circuitFor, circuits, clamp, grid } from '../src/game/circuit.ts'
import { maxTurnRate } from '../src/game/dynamics.ts'
import { type Car, idleControls, makeRace, type Race, stepRace, timeStep } from '../src/game/race.ts'
import type { Weather } from '../src/game/setup.ts'
import { defaults, garage, isGT, type Model, type Rules } from '../src/game/vehicles.ts'
import { stepFullField } from './field-run.ts'

const neutral = [idleControls(), idleControls()] as const

// Cruise along a fixed lane using the same steering input available to a
// player. The feedforward follows the bend; feedback corrects heading and
// lateral drift without changing the car's pose.
function laneSteering(race: Race, car: Car, lane: number) {
  const bend = race.circuit.at(car.distance).bend
  const roadTurn = (car.speed * bend) / (1 - car.offset * bend)
  const heading = Math.atan2(Math.sin(car.yaw), Math.cos(car.yaw))
  const requested =
    1.2 * roadTurn +
    0.5 * (roadTurn - car.yawRate) -
    2 * heading -
    0.3 * (car.offset - lane) -
    0.05 * car.slip
  return { ...idleControls(), axis: clamp(requested / maxTurnRate(car.speed), -1, 1) }
}

test('AI rejoins after spins, reversing out of a head-on wall contact when necessary', () => {
  for (const weather of ['clear', 'rain', 'snow'] as const) {
    for (const sign of [-1, 1]) {
      for (const angle of [1.7, Math.PI, 2 * Math.PI]) {
        const race = running(7, false, { weather })
        race.elapsed = 5
        const [player, rival] = race.cars
        player.distance = 800
        Object.assign(rival, { distance: 12, offset: 5 * sign, yaw: angle * sign, speed: 7 })
        let reversed = false
        for (let i = 0; i < 14 / timeStep; i++) {
          const before = rival.yaw
          stepRace(race, neutral)
          if (rival.speed < -1) reversed = true
          assert.ok(Math.abs(rival.yaw - before) < 0.04)
        }
        assert.ok(rival.distance > 100 && Math.cos(rival.yaw) > 0.8)
        if (angle === 1.7) assert.ok(reversed)
      }
    }
  }
})

test('AI leaves room for a driver coming head-on across the lap seam', () => {
  const race = running(3, false, {})
  race.elapsed = 9
  const [player, rival] = race.cars
  Object.assign(player, { distance: 20, yaw: Math.PI, offset: 0, speed: 40 })
  Object.assign(rival, { distance: -120, offset: 0, speed: 40 })
  while (rival.distance < player.distance + 6 && race.elapsed < 13) {
    stepRace(race, neutral)
    assert.equal(rival.jolt, 0)
    if (Math.abs(rival.distance - player.distance) < 5)
      assert.ok(Math.abs(rival.offset - player.offset) > 2.2)
  }
  assert.ok(rival.distance >= player.distance + 6)
})

test('AI leaves its tow for oncoming cars across the lap seam and ignores finishers', () => {
  const r = running(3, false, {})
  const [player, rival] = r.cars
  const plan = racecraft(r.circuit, 0.5, () => 65)
  const approach = () => plan(rival, r.cars, 0, 65, 0, true, 0)
  Object.assign(rival, { distance: -12, offset: 0, speed: 40 })
  Object.assign(player, { distance: 20, offset: 1, speed: 40 })
  assert.equal(approach().line, 1)
  player.yaw = -3 * Math.PI
  const meet = approach()
  assert.ok(meet.hazard && meet.urgent && meet.target < rival.speed)
  assert.ok(meet.line < -1.5)
  player.distance = 105
  assert.ok(approach().line < -1.5)
  player.finish = 10
  assert.equal(approach().line, 0)
  assert.equal(approach().hazard, false)
})
const weatherTypes = ['clear', 'rain', 'snow', 'showers'] as const
const levels = ['easy', 'normal', 'hard'] as const

function running(track: number, reverse: boolean, options: Partial<Rules>, field?: Model[]) {
  const race = makeRace(
    circuitFor(track, reverse),
    1,
    {
      ...defaults,
      mode: 'solo',
      opponents: 1,
      ...options,
    },
    undefined,
    field,
  )
  race.phase = 'racing'
  return race
}

// Two AI cars enter a long straight almost at the same speed. Give the
// faster driver a tow and enough time to pull out, in either direction.
function chase(
  track: number,
  model: Model,
  weather: Weather,
  difficulty: (typeof levels)[number],
  style: number,
  gap: number,
) {
  const reverse = (gap === 12) === (style % 2 === 1)
  const r = running(track, reverse, { weather, difficulty, opponents: 3, vehicles: [model, 'm4'] })
  const [player, follower, leader] = r.cars
  r.cars.pop()
  r.elapsed = 9
  // The start line is close to Parabolica's exit on the surveyed Monza.
  const monza = reverse ? -860 : -200
  const start = track === 7 ? (reverse ? r.circuit.length - 19550 : 17845) : monza
  const stop = track === 7 ? (reverse ? r.circuit.length - 17890 : 19520) : monza + 1040
  player.distance = start - 500
  Object.assign(leader, { distance: start + gap, offset: -1.6, speed: 54 })
  Object.assign(follower, { distance: start, offset: -1.6, speed: 55.5 })
  r.brains[leader.id] = makeAI(r.circuit, leader, difficulty, style)
  r.brains[follower.id] = makeAI(r.circuit, follower, difficulty, 0)
  let clear = 0,
    pass = false,
    peakDraft = 0,
    jolt = 0
  while (Math.max(follower.distance, leader.distance) < stop && r.elapsed < 54) {
    stepRace(r, neutral)
    clear = follower.distance > leader.distance + 6 ? clear + timeStep : 0
    if (clear > 0.7) pass = true
    peakDraft = Math.max(peakDraft, follower.draft)
    jolt = Math.max(jolt, follower.jolt, leader.jolt)
  }
  return { pass, peakDraft, jolt }
}

test('an AI uses the tow and stays a car length clear after overtaking a close-paced AI', () => {
  for (const track of [3, 7])
    for (const weather of weatherTypes) {
      const run = chase(track, 'm4', weather, 'hard', 1, 18)
      assert.ok(run.pass && run.peakDraft > 0.25, `${track} ${weather} ${JSON.stringify(run)}`)
      assert.equal(run.jolt, 0)
    }
})

test('allow for a second cruiser blocking the preferred side and hold the pass across the lap seam', () => {
  for (const weather of weatherTypes)
    for (const side of [-1, 1]) {
      const r = running(3, side < 0, {
        mode: 'duel',
        duelOpponents: 2,
        weather,
        difficulty: 'hard',
        setup: [
          { ...defaults.setup[0], minimum: 144 },
          { ...defaults.setup[1], minimum: 144 },
        ],
      })
      const [lead, blocker, rival] = r.cars
      r.cars.pop()
      r.elapsed = 12
      Object.assign(lead, { distance: -85, speed: 40, offset: 0, cruising: true })
      Object.assign(blocker, { distance: -79, speed: 40, offset: 3.2 * side, cruising: true })
      Object.assign(rival, { distance: r.circuit.length - 116, speed: 43, offset: 1.9 * side })
      // Neither AI timing nor the wrap at the start can release the lane early.
      r.laps = 2
      r.brains[rival.id] = makeAI(r.circuit, rival, 'hard', 0)
      let clearance = Infinity
      while (r.elapsed < 24 && rival.distance < r.circuit.length + blocker.distance + 8) {
        stepRace(r, [laneSteering(r, lead, 0), laneSteering(r, blocker, 3.2 * side)])
        for (const car of [lead, blocker]) {
          assert.equal(car.jolt, 0, `${weather} · ${side} · car ${car.id} at ${car.distance} m`)
          if (Math.abs(rival.distance - r.circuit.length - car.distance) < 4.8)
            clearance = Math.min(clearance, Math.abs(car.offset - rival.offset))
        }
      }
      assert.ok(Number.isFinite(clearance) && clearance > 2.2)
      assert.ok(rival.distance > r.circuit.length + blocker.distance + 6)
    }
})

test('parked drivers at a corner entry or apex stay untouched in the wet and snow', () => {
  for (const [track, reverse, spot] of [
    [0, false, 256],
    [1, false, 238],
    [6, true, 273],
    [7, true, 220],
  ] as const)
    for (const weather of ['rain', 'snow', 'showers'] as const) {
      const r = running(track, reverse, { mode: 'duel', duelOpponents: 2, weather, difficulty: 'hard' })
      const [a, b, rival] = r.cars
      r.cars.pop()
      a.distance = b.distance = spot
      if (track === 6) {
        a.offset = -1
        b.offset = 3
      }
      while (r.elapsed < 35 && rival.distance < spot + 50) stepRace(r, neutral)
      assert.ok(rival.distance >= spot + 50)
      for (const player of [a, b]) {
        assert.equal(player.distance, spot)
        assert.equal(player.speed, 0)
      }
    }
})

function firstCorner(weather: Weather, start: number, style = 0) {
  const r = running(0, false, { weather })
  const [player, car] = r.cars
  player.distance = -500
  r.elapsed = start
  Object.assign(car, { distance: 100, offset: 0, speed: 36 })
  r.brains[1] = makeAI(r.circuit, car, 'normal', style)
  let brake = 0
  while (car.distance < 250 && r.elapsed < start + 12) {
    stepRace(r, neutral)
    if (!brake && car.braking) brake = car.distance
  }
  assert.ok(brake > 100 && car.distance >= 250)
  return { brake, offset: car.offset, speed: car.speed }
}

test('a passing shower moves braking upstream and leaves more apex room until the road dries', () => {
  const dry = firstCorner('showers', 1.6)
  const wet = firstCorner('showers', 25)
  const drying = firstCorner('showers', 50)
  const snow = firstCorner('snow', 3)
  for (const field of ['offset', 'brake', 'speed'] as const) {
    assert.ok(dry[field] > drying[field] && drying[field] > wet[field])
    assert.ok(dry[field] > snow[field])
  }
})

test('driver styles use distinct lines and braking points in identical cars', () => {
  const late = firstCorner('clear', 3, 2)
  const patient = firstCorner('clear', 3, 3)
  assert.ok(late.brake > patient.brake + 2)
  assert.ok(late.offset > patient.offset + 0.7)
  assert.deepEqual(late, firstCorner('clear', 3, 2))
})

test('a player hundreds of metres ahead or behind cannot change the controls or the AI car', () => {
  const r = running(7, false, { difficulty: 'hard', weather: 'snow' })
  const [player, rival] = r.cars
  Object.assign(rival, { distance: 19800, speed: 52 })
  Object.freeze(rival)
  function command(gap: number) {
    player.distance = rival.distance + gap
    const brain = makeAI(r.circuit, rival, 'hard', 0)
    return brain(rival, r.cars, 23, timeStep)
  }
  assert.deepEqual(command(350), command(-350))
})

// Count the actual position corrections made by race.contact(), including
// very light side touches. drive() writes distance once per step. Each
// additional write before finish is one half of a corrected pair. City
// traffic advances after those pairs and only corrects the racer's distance.
function observeContacts(race: Race, step = () => stepRace(race, neutral)) {
  const n = race.cars.length
  const writes = new Uint8Array(n)
  const last = new Float64Array((n + race.traffic.length) * n).fill(-1)
  let first = -1,
    traffic = -1,
    contacts = 0
  for (const [i, vehicle] of race.traffic.entries()) {
    let distance = vehicle.distance
    Object.defineProperty(vehicle, 'distance', {
      get: () => distance,
      set(value: number) {
        traffic = n + i
        distance = value
      },
    })
  }
  for (const car of race.cars) {
    let distance = car.distance
    Object.defineProperty(car, 'distance', {
      get() {
        return distance
      },
      set(value: number) {
        distance = value
        if (car.finish !== null || writes[car.id]++ === 0) return
        if (traffic < 0 && first < 0) {
          first = car.id
          return
        }
        const pair = (traffic < 0 ? first : traffic) * n + car.id
        // Count a sustained rub once, with a 400 ms gap between incidents.
        if (race.elapsed - last[pair] > 0.4) contacts++
        last[pair] = race.elapsed
        if (traffic < 0) first = -1
      },
    })
  }
  return () => {
    writes.fill(0)
    traffic = -1
    step()
    assert.equal(first, -1)
    return contacts
  }
}

test('a full mixed grid clears both parked players, including on the second lap', () => {
  const r = running(1, false, {
    mode: 'duel',
    duelOpponents: 4,
    vehicles: ['m4', 'formula'],
    difficulty: 'hard',
  })
  r.laps = 2
  const advance = observeContacts(r)
  while (r.cars.some((c) => c.id >= 2 && c.finish === null) && r.elapsed < 120)
    assert.equal(advance(), 0)
  for (const player of r.cars.slice(0, 2)) assert.equal(player.distance, grid)
  for (const rival of r.cars.slice(2)) assert.equal(rival.lapTimes.length, 2)
})

function closeOnCruiser(
  start: number,
  weather: Weather,
  gap = 18,
  reverse = false,
  side = -1,
  model?: Model,
) {
  const r = running(
    3,
    reverse,
    {
      difficulty: 'hard',
      weather,
      setup: [{ ...defaults.setup[0], minimum: 72 }, defaults.setup[1]],
    },
    model && ['m4', model],
  )
  const [player, rival] = r.cars
  r.elapsed = 12
  Object.assign(player, { distance: start + gap, offset: side * 2.5, speed: 20, cruising: true })
  Object.assign(rival, { distance: start, offset: side * 2.8, speed: 43 })
  r.brains[1] = makeAI(r.circuit, rival, 'hard', 0)
  const advance = observeContacts(r, () =>
    stepRace(r, [laneSteering(r, player, side * 2.5), idleControls()]),
  )
  const scenario = JSON.stringify({ start, weather, gap, reverse, side, model: rival.model })
  let braked = false,
    peakDirt = 0,
    clearance = Infinity
  while (r.elapsed < 17 && rival.distance < player.distance + 15) {
    assert.equal(advance(), 0, scenario)
    if (Math.abs(rival.steer) < 0.75 && rival.pedal < -0.6) braked = true
    if (Math.abs(rival.distance - player.distance) < 4.5)
      clearance = Math.min(clearance, Math.abs(rival.offset - player.offset))
    peakDirt = Math.max(peakDirt, rival.dirt)
    assert.ok(Math.abs(rival.offset) < rival.roadEdge && rival.dirt < 0.5, scenario)
  }
  assert.ok(player.cruising && rival.distance >= player.distance + 15, scenario)
  // With too little room for the wider lane, a wheel may run onto the
  // verge during the pass, but it must be back on the road promptly.
  for (let i = 0; rival.dirt > 0 && i < 0.5 / timeStep; i++) assert.equal(advance(), 0, scenario)
  assert.equal(rival.dirt, 0, scenario)
  return { braked, peakDirt, clearance }
}

test('a sudden speed differential on snow calls for braking before full steering lock', () => {
  const run = closeOnCruiser(-400, 'snow')
  assert.ok(run.braked)
  assert.equal(run.peakDirt, 0)
})

test('front- and rear-heavy GTs clear the slower car on both sides of the Monza bends', () => {
  for (const model of garage.filter(isGT)) {
    for (const weather of ['clear', 'snow'] as const) {
      const exit = closeOnCruiser(-400, weather, 18, false, -1, model)
      assert.equal(exit.peakDirt, 0, model)
    }
    for (const start of [375, 400])
      assert.ok(closeOnCruiser(start, 'snow', 18, false, -1, model).braked, model)
    assert.ok(closeOnCruiser(-400, 'snow', 18, true, 1, model).braked, model)
  }
})

test('a closing car escapes without a touch on the bend exit and the cambered straight', () => {
  for (const weather of weatherTypes) {
    assert.equal(closeOnCruiser(-400, weather).peakDirt, 0)
    for (const start of [100, 375, 400]) assert.ok(closeOnCruiser(start, weather).braked)
  }
  for (const side of [-1, 1]) assert.ok(closeOnCruiser(-400, 'snow', 18, true, side).braked)
})

test('with time to pass a cruiser the AI uses the wider lane and keeps all wheels on track', () => {
  for (const reverse of [false, true])
    for (const side of [-1, 1])
      for (const weather of weatherTypes) {
        const run = closeOnCruiser(reverse ? -400 : 200, weather, 30, reverse, side)
        assert.ok(Number.isFinite(run.clearance) && run.clearance > 2.6)
        assert.equal(run.peakDirt, 0)
      }
})

// An opt-in reproducible before/after measurement. The report intentionally
// includes every attempt, even when the two drivers cannot complete a pass.
if (process.env.APEX_AI_REPORT === '1')
  test('AI simulation report', () => {
    let attempts = 0,
      passes = 0,
      jolts = 0
    for (const track of [7, 3])
      for (const model of ['formula', 'm4'] as const)
        for (const weather of weatherTypes)
          for (const level of ['normal', 'hard'] as const)
            for (const style of [1, 2, 3, 4])
              for (const gap of [12, 18, 26]) {
                const result = chase(track, model, weather, level, style, gap)
                attempts++
                passes += Number(result.pass)
                jolts += Number(result.jolt > 0)
              }
    console.log({ attempts, passes, jolts })

    let fields = 0,
      drivers = 0,
      finished = 0,
      incidents = 0,
      playerMoves = 0,
      offTrack = 0,
      lapTime = 0
    for (const track of circuits)
      for (const [w, weather] of weatherTypes.entries())
        for (const [i, mode] of (['solo', 'duel'] as const).entries()) {
          const choice = track.index + w + i
          const r = running(track.index, choice % 2 === 1, {
            mode,
            weather,
            opponents: 5,
            duelOpponents: 4,
            difficulty: levels[choice % 3],
            vehicles: mode === 'solo' ? ['mustang', 'huracan'] : ['m4', 'formula'],
          })
          const ai = r.cars.slice(r.humans)
          // A mixed field on the Ring can be split by more than the
          // finish grace period. Keep timing each car for this report.
          const advance = observeContacts(r, () => stepFullField(r))
          let contacts = 0
          while (
            r.phase === 'racing' &&
            r.elapsed < Math.max(150, track.length / 16) &&
            ai.some((c) => c.finish === null)
          ) {
            contacts = advance()
            for (const c of ai) if (c.finish === null && c.dirt > 0) offTrack += timeStep
          }
          fields++
          incidents += contacts
          drivers += ai.length
          playerMoves += Number(r.cars.slice(0, r.humans).some((c) => c.distance !== grid))
          for (const c of ai) {
            if (c.finish !== null) finished++
            lapTime += (c.finish ?? r.elapsed) / ai.length
          }
        }
    console.log({
      fields,
      drivers,
      finished,
      incidents,
      playerMoves,
      offTrack: offTrack.toFixed(2),
      mean: (lapTime / fields).toFixed(2),
    })
  })
