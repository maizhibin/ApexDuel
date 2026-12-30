import assert from 'node:assert/strict'
import { test } from 'node:test'
import { racecraft } from '../src/game/ai-traffic.ts'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import type { Weather } from '../src/game/setup.ts'
import { defaults, garage, type Model } from '../src/game/vehicles.ts'

const idle = [idleControls(), idleControls()] as const

function approach(
  track: number,
  reversed: boolean,
  weather: Weather,
  distance: number,
  field: readonly [Model, Model] = ['m4', 'm4'],
) {
  const race = makeRace(
    circuitFor(track, reversed),
    3,
    { ...defaults, mode: 'solo', opponents: 1, difficulty: 'hard', weather },
    undefined,
    field,
  )
  race.phase = 'racing'
  race.elapsed = 12
  const [player, rival] = race.cars
  Object.assign(player, { distance, offset: 0 })
  Object.assign(rival, { distance: distance - 120, offset: 0, speed: 31 })
  return { race, player, rival }
}

// A stationary car's distance or offset changes even on a light contact.
// Check both throughout the pass, including when the AI rejoins its line.
function passStopped({ race, player, rival }: ReturnType<typeof approach>) {
  const { offset, distance } = player
  const context = [
    race.circuit.name,
    race.circuit.reversed,
    player.model,
    rival.model,
    distance,
    offset,
    race.rules.weather,
    player.yaw,
  ].join(' ')
  let side = 0
  let dirt = 0
  while (rival.distance < distance + 14 && race.elapsed < 32) {
    stepRace(race, idle)
    assert.equal(player.distance, distance, context)
    assert.equal(player.offset, offset, context)
    assert.ok(Math.abs(rival.offset) < rival.roadEdge, context)
    if (Math.abs(rival.distance - distance) < 1) side = Math.sign(rival.offset - offset)
    dirt = Math.max(dirt, rival.dirt)
  }
  assert.ok(side && rival.distance >= distance + 14, context)
  return { side, dirt }
}

test('a car stranded at the exit of a banked or uphill bend keeps its full angled footprint', () => {
  for (const [id, exit] of [
    [0, 333],
    [1, 324],
    [2, 286],
  ])
    for (const reversed of [false, true])
      for (const weather of ['clear', 'rain', 'snow'] as const)
        for (const degrees of [-90, -30, 0, 30, 90]) {
          const scene = approach(id, reversed, weather, reversed ? -exit : exit)
          scene.player.yaw = (degrees * Math.PI) / 180
          assert.equal(passStopped(scene).dirt, 0)
        }
})

test('long cars leave extra room for a diagonal obstruction on the downhill bend at Yunfeng', () => {
  for (const [angle, parked, moving] of [
    [-50, 'lyra', 'formula'],
    [50, 'vela', 'formula'],
    [50, 'c8', 'nova'],
  ] as const) {
    const scene = approach(0, true, 'clear', 350, [parked, moving])
    scene.player.yaw = (angle * Math.PI) / 180
    assert.equal(passStopped(scene).dirt, 0)
  }
})

test('a narrow GP straight needs the same braking margin in snow as a narrow Ring approach', () => {
  const scene = approach(3, true, 'snow', 3745, ['m4', 'lyra'])
  Object.assign(scene.player, { offset: 0.15, yaw: (-51 * Math.PI) / 180 })
  // Start before the preceding corner so the driver sets its own entry speed.
  Object.assign(scene.rival, { distance: 3545, speed: 0 })
  assert.equal(passStopped(scene).dirt, 0)
})

test('a blocked narrow corner uses the open shoulder and keeps clear of gravel in both directions', () => {
  for (const reversed of [false, true]) {
    const side = reversed ? -1 : 1
    for (const weather of ['clear', 'rain', 'snow'] as const) {
      const scene = approach(7, reversed, weather, 3890 * side)
      scene.player.yaw = Math.PI / 2
      assert.equal(scene.race.circuit.vergeAt(scene.player.distance, -side).sand, true)
      assert.equal(passStopped(scene).side, side)
    }
  }
})

test('the driver slows before using the snowy verge, without sliding out into the barrier', () => {
  const scene = approach(7, true, 'snow', 5130)
  Object.assign(scene.player, { offset: 0.35, yaw: (100 * Math.PI) / 180 })
  Object.assign(scene.rival, { distance: 4930, speed: 0 })
  assert.ok(passStopped(scene).dirt <= 0.5)
})

test('a fast approach to a cruiser leaves more steering grip and space on either kind of bend', () => {
  const { race, player, rival } = approach(1, false, 'clear', 235)
  player.speed = 20
  Object.assign(rival, { distance: 190, speed: 40 })
  for (const side of [-1, 1]) {
    const plan = (bend: number) =>
      racecraft(race.circuit, 0.5, () => 50)(rival, race.cars, side, 50, 0, false, bend)
    const straight = plan(0)
    const turn = plan(side * 0.008)
    assert.ok(turn.target < straight.target && turn.target > player.speed)
    assert.ok((turn.line - straight.line) * side > 0.3)
  }
})

// Derive the bend in the direction of travel, including the opposite end
// of a reversed lap. Stop at entry, midpoint and exit in each case.
function* firstTurns() {
  for (const track of circuits.filter((c) => c.series === 'original'))
    for (const reversed of [false, true]) {
      const { samples, step } = circuitFor(track.index, reversed)
      const entry = samples.findIndex((p) => Math.abs(p.bend) > 0.005)
      assert.ok(entry > 0)
      const side = Math.sign(samples[entry].bend)
      let exit = entry
      while (exit < samples.length && samples[exit].bend * side > 0.005) exit++
      for (const i of [entry, (entry + exit) / 2, exit])
        yield { track: track.index, reversed, distance: Math.round(i * step) }
    }
}

if (process.env.APEX_AI_REPORT === '1') {
  test('each original first turn clears a stopped driver at entry, midpoint and exit', () => {
    let passes = 0
    for (const { track, reversed, distance } of firstTurns())
      for (const weather of ['clear', 'rain', 'snow'] as const)
        for (const offset of [-4.5, -2.8, 0, 2.8, 4.5])
          for (const degrees of [0, -15, 15, -30, 30, -36, 36, -45, 45, 90]) {
            const scene = approach(track, reversed, weather, distance)
            scene.player.offset = offset
            scene.player.yaw = (degrees * Math.PI) / 180
            assert.equal(passStopped(scene).dirt, 0)
            passes++
          }
    console.log({ passes })
  })

  test('all models can approach and pass an angled obstruction in each weather preset', () => {
    let rotation = 0,
      passes = 0
    for (const { track, reversed, distance } of firstTurns())
      for (const weather of ['clear', 'rain', 'snow', 'showers'] as const)
        for (const degrees of [-50, -30, 30, 50]) {
          // Rotate the parked car after each scenario to cover every pairing
          // without running the full Cartesian product on every corner.
          for (const [i, moving] of garage.entries()) {
            const parked = garage[(i + rotation) % garage.length]
            const scene = approach(track, reversed, weather, distance, [parked, moving])
            scene.player.yaw = (degrees * Math.PI) / 180
            assert.equal(passStopped(scene).dirt, 0)
            passes++
          }
          rotation++
        }
    console.log({ passes })
  })
}
