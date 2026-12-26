import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { circuits } from '../src/game/circuit.ts'
import { measureSetup } from '../src/game/garage.ts'
import {
  copyLivery,
  hexColor,
  liveryFor,
  numberText,
  paints,
  readLivery,
  sameLivery,
} from '../src/game/livery.ts'
import { makeRace } from '../src/game/race.ts'
import { factory } from '../src/game/setup.ts'
import { trialKey } from '../src/game/trial.ts'
import { defaults, garage, type Rules } from '../src/game/vehicles.ts'
import { finishBody } from '../src/render/finish.ts'
import { bodyPaint, lettering } from '../src/render/livery.ts'

const navy = { paint: 2, pattern: 1, primaryColor: '#222651', accentColor: '#fbbc3a', raceNumber: 71 }
const coral = { paint: 4, pattern: 4, primaryColor: '#f82759', accentColor: '#51dde6', raceNumber: 8 }

test('legacy paint indices, midnight black, leading zeroes and corrupt overrides remain independent', () => {
  assert.deepEqual(readLivery(0, { paint: 7, pattern: 5 }), { paint: 7, pattern: 5 })
  assert.equal(liveryFor(1).palette, paints[1])
  assert.equal(liveryFor(1, { paint: 2, raceNumber: 97 }).palette, paints[2])
  assert.equal(hexColor('#000000'), '#000000')
  assert.equal(hexColor('#FFabC9'), '#ffabc9')
  for (const input of ['#abc', '#223344ff', 'red', 'url(data:,x)', ' #010203', 13, {}, ['#ffffff']])
    assert.equal(hexColor(input), undefined)
  assert.deepEqual(
    readLivery(1, { ...navy, primaryColor: 'bad', accentColor: '#01FfBA', raceNumber: 100 }),
    { paint: 2, pattern: 1, accentColor: '#01ffba' },
  )
  for (const n of [0, -2, 1.2, NaN, Infinity, 100])
    assert.equal(liveryFor(1, { raceNumber: n }).raceNumber, 2)
  for (let n = 1; n <= 99; n++)
    assert.equal(numberText(liveryFor(1, { raceNumber: n }).raceNumber), n < 10 ? `0${n}` : String(n))
  assert.equal(liveryFor(0, { primaryColor: '#000000' }).palette.shade, '#000000')
  assert.equal(lettering('#040404'), '#fcfcff')
  assert.equal(lettering('#f8fafc'), '#0b1020')
})

test('every chassis can carry separate P1 and P2 colours without changing the field, timing or physics', () => {
  for (const model of garage) {
    const stock: Rules = { ...defaults, vehicles: [model, model], duelOpponents: 2 }
    const custom: Rules = {
      ...stock,
      setup: [
        { ...factory(), ...navy },
        { ...factory(), ...coral },
      ],
    }
    const race = makeRace(circuits[0], 1, custom)
    const original = makeRace(circuits[0], 1, stock)
    assert.deepEqual(
      race.cars.map((c) => c.spec),
      original.cars.map((c) => c.spec),
    )
    assert.deepEqual(race.cars.slice(2).map(copyLivery), original.cars.slice(2).map(copyLivery))
    assert.deepEqual(race.cars.slice(0, 2).map(copyLivery), [liveryFor(0, navy), liveryFor(1, coral)])
    assert.equal(trialKey(circuits[0], stock), trialKey(circuits[0], custom))
    assert.deepEqual(
      measureSetup(model, 'rain', custom.setup[0]),
      measureSetup(model, 'rain', stock.setup[0]),
    )
    const solo = makeRace(circuits[0], 1, { ...custom, mode: 'solo' })
    assert.deepEqual(copyLivery(solo.cars[1]), liveryFor(1))
  }
})

test('the editable body keeps its own finish, GPU resources and baked shading between colour changes', () => {
  const source = liveryFor(0)
  const body = bodyPaint(source, true)
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), body.paint)
  finishBody(new THREE.Group().add(mesh), 'formula')
  const material = mesh.material
  assert.equal(material.vertexColors, true)
  for (const options of [navy, coral, navy]) {
    const next = liveryFor(0, { ...options, pattern: 0 })
    assert.ok(body.repaint(next))
    assert.ok(sameLivery(body.livery, next))
    assert.equal(mesh.material, material)
    assert.equal(mesh.material.color.getHexString(), options.primaryColor.slice(1))
    assert.equal(source.palette, paints[0])
  }
  const before = copyLivery(body.livery)
  assert.equal(body.repaint(liveryFor(0, navy)), false)
  assert.deepEqual(body.livery, before)
  mesh.geometry.dispose()
  material.dispose()
  body.paint.dispose()
})
