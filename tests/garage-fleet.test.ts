import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { circuits } from '../src/game/circuit.ts'
import { measureSetup } from '../src/game/garage.ts'
import { paintFor, paints, patternFor, patterns } from '../src/game/livery.ts'
import { makeRace } from '../src/game/race.ts'
import { factory, limits } from '../src/game/setup.ts'
import {
  defaults,
  editions,
  garage,
  marques,
  startingField,
  teams,
  vehicles,
} from '../src/game/vehicles.ts'
import { shapes, shell } from '../src/render/gt-body.ts'
import { dialAccent, marque } from '../src/render/trim.ts'

test('the car guide reports the same default dry setup figures as the garage', () => {
  const rows = readFileSync(new URL('../docs/VEHICLES.md', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').map((cell) => cell.trim()))
  for (const model of garage) {
    const spec = vehicles[model]
    const setup = factory()
    const { seconds, metres, lateralG } = measureSetup(model, 'clear', setup)
    const row = rows.find((cells) => cells[1] === spec.name)
    assert.deepEqual(
      row?.slice(2, 6),
      [
        `${limits(spec, setup).max} km/h`,
        `${seconds.toFixed(2)} 秒`,
        `${metres.toFixed(1)} 米`,
        `${lateralG.toFixed(2)} g`,
      ],
      spec.name,
    )
  }
})

test('each GT has its own body profile fitted to both axles and a complete driver display', () => {
  const profiles = new Set<string>()
  for (const model of garage) {
    assert.ok(marques[model] && editions[model] && marque[model] && dialAccent[model])
    if (model === 'formula') continue
    const { front, rear, length, width } = vehicles[model]
    const { sections, cabin } = shapes[model]
    profiles.add(JSON.stringify(sections))
    for (let i = 1; i < sections.length; i++) assert.ok(sections[i][0] > sections[i - 1][0], model)
    const surface = shell(model)
    assert.ok(-length / 2 < surface.z0 && surface.z1 < length / 2, model)
    assert.ok(surface.z0 < -front - 0.374 && rear + 0.374 < surface.z1, model)
    const [nose, roof, back, tail, height] = cabin
    assert.ok(-front < nose && nose < roof && roof < back && back < tail && tail < surface.z1, model)
    for (const axle of [-front, rear]) {
      assert.ok(Math.abs(surface.width(axle) - width * 0.5) < 0.02, model)
      for (let i = 0; i <= 44; i++) {
        const angle = (Math.PI * i) / 44
        const z = axle - 0.374 * Math.cos(angle)
        const shoulder = surface.deck(surface.width(z), z)
        assert.ok(shoulder > 0.341 + 0.374 * Math.sin(angle) && shoulder < height, model)
      }
    }
  }
  assert.ok(profiles.size >= 12)
  assert.equal(profiles.size, garage.length - 1)
})

test('every GT can be picked as an AI rival, with no duplicates on a six-car GT grid', () => {
  const gt = garage.filter((model) => model !== 'formula')
  const rivals = new Set<string>()
  for (const model of gt) {
    const field = startingField({
      ...defaults,
      mode: 'solo',
      opponents: 5,
      vehicles: [model, 'formula'],
    })
    rivals.add(field[1])
    assert.equal(new Set(field).size, 6)
    assert.ok(!field.includes('formula'))
  }
  assert.deepEqual(rivals, new Set(gt))
})

test('paints and patterns survive independent GT and Formula choices and default by driver', () => {
  assert.equal(new Set(paints.map((p) => p.color)).size, paints.length)
  assert.equal(new Set(patterns.map((p) => p.name)).size, patterns.length)
  for (const [i, team] of teams.entries()) {
    assert.equal(paints[paintFor(i)].color, team.paint)
    for (const invalid of [-1, 0.2, Number.NaN, 100]) {
      assert.equal(paintFor(i, invalid), paintFor(i))
      assert.equal(patternFor(i, invalid), patternFor(i))
    }
  }
  for (const paint of paints.keys()) {
    for (const pattern of patterns.keys()) {
      const race = makeRace(circuits[0], 1, {
        ...defaults,
        vehicles: ['f296', 'formula'],
        duelOpponents: 4,
        setup: [
          { ...factory(), paint, pattern },
          { ...factory(), paint: 0, pattern: 5 },
        ],
      })
      const [p1, p2, ...rivals] = race.cars
      assert.deepEqual([p1.paint, p1.pattern, p2.paint, p2.pattern], [paint, pattern, 0, 5])
      assert.deepEqual(
        rivals.map((car) => car.paint),
        [2, 3, 4, 5],
      )
      assert.deepEqual(
        rivals.map((car) => car.pattern),
        [1, 2, 3, 4],
      )
    }
  }
})
