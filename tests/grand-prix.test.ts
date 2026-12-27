import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Circuit, circuitFor, circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { gpData } from '../src/game/grand-prix-data.ts'
import { idleControls, makeRace, timeStep } from '../src/game/race.ts'
import { racingLine } from '../src/game/racing-line.ts'
import { cornerSpeed, roadForces, wheelLoad } from '../src/game/road-forces.ts'
import { vehicles } from '../src/game/vehicles.ts'

const rounds = circuits.filter((c) => c.series === 'f1')
const [monza, silverstone, shanghai, spielberg] = rounds

function near(value: number, expected: number, tolerance: number) {
  assert.ok(Math.abs(value - expected) < tolerance, `${value} outside ${expected} ± ${tolerance}`)
}

test('GP control lines lead to the mapped start in each UTM zone, with the published lap relief', () => {
  // FIA control-to-start offsets, OSM start nodes in UTM, F1 high-low range.
  // These are independent checks, not positions from the spline knots.
  const surveys = [
    [monza, gpData.monza, 309, 521920.83, 5051751.55, 12.8],
    [silverstone, gpData.silverstone, 134.36, 635563.9, 5770595.95, 11.3],
    [shanghai, gpData.shanghai, 190, 330716.93, 3468353.74, 7.4],
    [spielberg, gpData.redbull, 119.7, 482222.47, 5229640.77, 63.3],
  ] as const
  for (const [c, data, start, east, north, relief] of surveys) {
    assert.ok(c.surveyed && c.project)
    assert.equal(c.step, 1)
    const [x, y] = c.project(c.at(start))
    near(data.frame[0] + x, east, 0.2)
    near(data.frame[1] - y, north, 0.2)
    const heights = c.samples.map((p) => p.height)
    near(Math.max(...heights) - Math.min(...heights), relief, 0.3)
    const reverse = circuitFor(c.index, true)
    for (const [s, p] of c.samples.entries()) {
      const q = reverse.at(-s)
      assert.equal(q.bank, -(p.bank ?? 0) || 0)
      assert.equal(q.vertical, p.vertical)
      assert.equal(q.halfWidth, p.halfWidth)
    }
  }
})

// Test the whole heading change, so artificially widening a turn or
// adding a chicane does not pass just because its peak points inwards.
function turns(c: Circuit, groups: [from: number, to: number, angle: number][]) {
  for (const [from, to, angle] of groups) {
    const radians = c.samples.slice(from, to).reduce((total, p) => total + p.bend, 0)
    near((radians * 180) / Math.PI, angle, 4)
  }
}

test('Rettifilo, Roggia, Ascari and the fast Silverstone esses retain their sequence and banking', () => {
  turns(monza, [
    [900, 950, 104],
    [950, 1015, -123],
    [2123, 2172, -73],
    [2172, 2220, 66],
    [3927, 3986, -56],
    [3998, 4120, 58],
    [4127, 4184, -45],
    [5108, 5519, 172],
  ])
  const { path } = racingLine(monza)
  assert.ok(path[886].offset < -3 && path[933].offset > 1.8)
  assert.ok(path[967].offset < -2 && path[1028].offset > 3)
  for (const s of [2530, 2886]) near(monza.at(s).bank ?? 0, -0.068, 0.005)
  turns(silverstone, [
    [3550, 3670, -30],
    [3672, 3780, 54],
    [3800, 3940, -60],
    [3940, 4135, 99],
    [4135, 4234, -31],
    [5494, 5556, -98],
  ])
  assert.ok((silverstone.at(903).bank ?? 0) < -0.02 && (silverstone.at(1049).bank ?? 0) > 0.02)
  assert.ok(silverstone.heightAt(3448) > 11 && silverstone.heightAt(5521) < 1.5)
})

test('Shanghai tightens through T2, opens onto the back straight and drops through the T5–6 transect', () => {
  turns(shanghai, [
    [474, 855, 305],
    [855, 1084, -242],
    [3123, 3191, -116],
    [3191, 3608, 291],
    [4782, 4841, 156],
  ])
  assert.ok(shanghai.at(821).bend > 3 * shanghai.at(550).bend)
  assert.ok(shanghai.at(3233).bend > 2 * shanghai.at(3411).bend)
  near(shanghai.heightAt(1452) - shanghai.heightAt(1656), 1.48, 0.08)
  near(shanghai.heightAt(753) - shanghai.heightAt(3930), 7.4, 0.1)
  const grades = shanghai.samples.map((p) => p.grade)
  near(Math.min(...grades), -0.08, 0.002)
  near(Math.max(...grades), 0.03, 0.002)
  const exit = shanghai.at(3411)
  near((Math.atan(-(exit.bank ?? 0)) * 180) / Math.PI, 6.84, 0.1)
  const speed = (bank: number) =>
    cornerSpeed(vehicles.m4, exit.bend, 0.8, 100, roadForces({ ...exit, bank }))
  assert.ok(speed(exit.bank ?? 0) > speed(0) + 3)
  const { path } = racingLine(shanghai)
  assert.ok(path[4811].offset > 1.8 && path[4811].offset < 2)
})

test('Spielberg takes the car layout, climbs to T3 and unloads the suspension over the crest', () => {
  turns(spielberg, [
    [430, 481, 78],
    [990, 1200, -20],
    [1371, 1427, 127],
    [2641, 2846, -127],
    [2966, 3139, -111],
    [3151, 3325, 51],
  ])
  assert.ok(spielberg.samples.slice(950, 1200).every((p) => Math.abs(p.bend) < 0.006))
  near(spielberg.at(1359).grade, 0.12, 0.003)
  near(spielberg.at(2861).grade, -0.093, 0.003)
  assert.ok(spielberg.heightAt(1472) > 63 && spielberg.heightAt(3105) < 13)
  assert.ok(wheelLoad(roadForces(spielberg.at(1472)), 40 ** 2) < 0.96)
  function coast(c: Circuit, distance: number) {
    const car = makeRace(c, 1).cars[0]
    Object.assign(car, { speed: 35, distance, offset: 0 })
    drive(c, car, idleControls(), timeStep)
    return car.speed
  }
  const downhill = coast(circuitFor(spielberg.index, true), spielberg.length - 1359)
  near((downhill - coast(spielberg, 1359)) / timeStep, 2.35, 0.05)
})

test('both edges and tapered rails advance through every metre of a hairpin without folding', () => {
  for (const c of rounds) {
    const reverse = circuitFor(c.index, true)
    for (const [s, p] of c.samples.entries()) {
      for (const side of [-1, 1]) {
        const verge = c.vergeAt(s, side)
        const next = c.vergeAt(s + 1, side)
        assert.deepEqual(verge, reverse.vergeAt(-s, -side))
        assert.ok(Math.abs(next.wall - verge.wall) < 0.25)
        const width = p.halfWidth ?? 0
        const strip = (verge.gravelGap ?? 0) + (verge.gravelWidth ?? 0)
        assert.ok(width >= 5.2 && width <= 7.51 && width + Math.max(1.23, strip) < verge.wall)
        for (const rail of [true, false]) {
          const a = c.at(s, side * (rail ? verge.wall : width))
          const b = c.at(s + 1, side * (rail ? next.wall : (c.at(s + 1).halfWidth ?? 0)))
          assert.ok((b.x - a.x) * p.tx + (b.z - a.z) * p.tz > 0.12, `${c.name} at ${s}`)
        }
      }
    }
  }
})

test('the gravel strip slows wheels beyond the Spielberg kerb and swaps sides on the reverse lap', () => {
  const s = 3830
  for (const c of [spielberg, circuitFor(spielberg.index, true)]) {
    const sign = c.reversed ? -1 : 1
    const distance = c.reversed ? c.length - s : s
    const side = -sign
    const { gravelGap, gravelWidth } = c.vergeAt(distance, side)
    assert.equal(gravelGap, 1.5)
    assert.equal(gravelWidth, 2.5)
    function coast(beyond: number, grass: boolean, yaw = 0) {
      const car = makeRace(c, 1).cars[0]
      Object.assign(car, {
        speed: 30,
        distance,
        yaw: yaw * side,
        offset: side * ((c.at(distance).halfWidth ?? 0) + beyond),
      })
      const bare = {
        ...c,
        vergeAt: (s: number, d: number) => ({ wall: c.vergeAt(s, d).wall, sand: false }),
      }
      drive(grass ? bare : c, car, idleControls(), timeStep)
      return car.speed
    }
    assert.equal(coast(0.3, false), coast(0.3, true))
    // At the same offset, a slide can put either axle on the gravel.
    assert.equal(coast(0.55, false), coast(0.55, true))
    for (const yaw of [-0.3, 0.3]) assert.ok(coast(0.55, false, yaw) < coast(0.55, true, yaw))
    assert.ok(coast(2.7, false) < coast(2.7, true))
    assert.equal(coast(5.5, false), coast(5.5, true))
  }
})
