import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asphaltEdge, barrier, circuitFor, circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'

test('real courses have their reference lengths, clockwise direction and a straight grid', () => {
  const tracks = circuits.filter((c) => c.series !== 'original')
  assert.deepEqual(
    tracks.map((c) => [c.name, c.country, c.length]),
    [
      ['蒙扎国家赛车场', '意大利', 5793],
      ['银石赛道', '英国', 5891],
      ['上海国际赛车场', '中国', 5451],
      ['红牛环赛道', '奥地利', 4326],
      ['纽博格林北环', '德国', 20832],
    ],
  )
  for (const c of tracks) {
    const heading = c.samples.reduce((angle, p) => angle + p.bend * c.step, 0)
    assert.ok(Math.abs(heading - 2 * Math.PI) < 0.001, c.name)
    for (let d = -150; d <= 150; d += 5) {
      const p = c.at(d)
      assert.ok(Math.abs(p.x) < 0.001 && Math.abs(p.z + d) < 0.001, c.name)
    }
  }
})

test('reversing a track keeps the grid, reverses corners and preserves exact lane geometry', () => {
  for (const [index, forward] of circuits.entries()) {
    const reverse = circuitFor(index, true)
    assert.equal(circuitFor(index, false), forward)
    assert.equal(circuitFor(index, true), reverse)
    assert.equal(reverse.index, index)
    assert.equal(forward.reversed, false)
    assert.equal(reverse.reversed, true)
    assert.equal(reverse.length, forward.length)
    assert.equal(reverse.series, forward.series)
    assert.ok(reverse.at(0).tz < -0.999)
    for (let d = -150; d < forward.length + 150; d += 3.75) {
      const side = 5 * Math.sin(d)
      const a = forward.at(-d, -side)
      const b = reverse.at(d, side)
      assert.ok(Math.hypot(a.x + b.x, a.z + b.z) < 1e-7)
      assert.ok(Math.hypot(a.tx - b.tx, a.tz - b.tz) < 1e-7)
      assert.ok(Math.abs(a.bend + b.bend) < 1e-7)
      assert.ok(Math.abs(a.height - b.height) < 1e-7)
      assert.ok(Math.abs(a.grade + b.grade) < 1e-7)
      assert.ok(Math.abs(forward.groundAt(a.x, a.z) - reverse.groundAt(b.x, b.z)) < 1e-7)
    }
  }
})

test('the Nordschleife drops to Breidscheid, climbs to Hohe Acht and rejoins a level grid', () => {
  for (const c of circuits) {
    if (c.series !== 'ring') {
      assert.ok(
        c.samples.every((p) => p.height === 0 && p.grade === 0),
        c.name,
      )
      continue
    }
    assert.ok(c.heightAt(8580) < -140)
    assert.ok(c.heightAt(13590) - c.heightAt(8580) > 135)
    for (let d = -180; d <= 180; d++) {
      assert.equal(c.heightAt(d), 0)
      assert.equal(c.at(d).grade, 0)
      for (const x of [-65, 0, 65]) assert.ok(Math.abs(c.groundAt(x, -d) + 0.06) < 1e-5)
    }
    for (const [i, p] of c.samples.entries()) {
      const d = i * c.step
      const grade = (c.heightAt(d + 1) - c.heightAt(d - 1)) / 2
      assert.ok(Math.abs(p.grade) < 0.1 && Math.abs(p.grade - grade) < 0.0002)
      for (const side of [-barrier, -asphaltEdge, 0, asphaltEdge, barrier]) {
        const point = c.at(d, side)
        const gap = point.height - c.groundAt(point.x, point.z)
        assert.ok(gap > 0.04 && gap < 0.35, `terrain clearance at ${d} m and ${side} m offset`)
      }
    }
  }
})

test('non-adjacent sections have space for both sets of barriers, boards and lights', () => {
  for (const { name, samples, step } of circuits) {
    // Sample at most 4 m apart. Include one full step in the clearance
    // for the combined uncertainty at both ends of each distance check.
    const stride = Math.floor(4 / step)
    const near = Math.ceil(100 / step)
    const clearance = (2 * (barrier + 15) + 4) ** 2
    for (let i = 0; i < samples.length; i += stride) {
      const a = samples[i]
      const end = Math.min(samples.length, i + samples.length - near)
      for (let j = i + near; j < end; j += stride) {
        const b = samples[j]
        if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < clearance)
          assert.fail(`${name} at samples ${i} and ${j}`)
      }
    }
  }
})

test('mixed AI grids lap both parked players in changing rain on real courses in both directions', () => {
  const neutral = [idleControls(), idleControls()] as const
  const tracks = circuits.filter((c) => c.series !== 'original')
  for (const circuit of tracks.flatMap((c) => [c, circuitFor(c.index, true)])) {
    const race = makeRace(circuit, 2, {
      ...defaults,
      duelOpponents: 4,
      vehicles: ['m4', 'formula'],
      weather: 'showers',
    })
    race.phase = 'racing'
    const rivals = race.cars.slice(race.humans)
    assert.equal(rivals.length, 4)
    while (race.elapsed < (race.laps * circuit.length) / 20 && rivals.some((c) => c.finish === null))
      stepRace(race, neutral)
    for (const car of rivals) {
      assert.ok(car.finish !== null, `${circuit.name} · ${car.model}`)
      assert.equal(car.lapTimes.length, race.laps)
    }
  }
})
