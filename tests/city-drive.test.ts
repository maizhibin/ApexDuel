import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import {
  driverPose,
  driveStreet,
  enterStreet,
  followsRoute,
  returnToRing,
} from '../src/game/city-drive.ts'
import { cityOptions, trafficLevels, westLakeVisit } from '../src/game/city-options.ts'
import { approachSignal, stopLine, streetSignals } from '../src/game/city-signals.ts'
import { streetNetwork } from '../src/game/city-streets.ts'
import {
  hangzhouDistance,
  hangzhouInWater,
  hangzhouJunctions,
  hangzhouNearest,
} from '../src/game/hangzhou.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { raceRecorder } from '../src/game/replay.ts'
import { readShare, sharedGrid, shareLink } from '../src/game/share.ts'
import { blindSpots } from '../src/game/spotter.ts'
import { defaults, garage } from '../src/game/vehicles.ts'
import { shorelineGeometry } from '../src/render/city-terrain.ts'
import { disposeGroup } from '../src/render/graphics.ts'
import { addGuide } from '../src/render/guide.ts'
import { incomingSpray } from '../src/render/rain-state.ts'
import { jumpToStop, roadName } from '../src/ui/city.ts'
import { streetDetail } from '../src/ui/street-map.ts'

const city = circuits[circuits.findIndex((c) => c.series === 'city')]
const solo = () => makeRace(city, 1, { ...defaults, mode: 'solo', city: { tour: true, traffic: 'off' } })
const idle = [idleControls(), idleControls()] as const

test('steering from Beishan Street onto a real side road clears the usual track edge and keeps the odometer', () => {
  const r = solo(),
    car = r.cars[0]
  const junction = hangzhouJunctions.find((j) => j.name === '保俶塔前山路')
  assert.ok(junction)
  r.phase = 'racing'
  assert.ok(returnToRing(r, car, junction.s - 8))
  assert.ok(car.street)
  const heading = car.street.heading
  car.speed = 7.7
  const controls = idleControls()
  for (let i = 0; i < 640; i++) {
    controls.left = car.street.heading > heading - 1.16
    controls.pedal = car.speed < 7.4 ? 0.35 : 0
    stepRace(r, [controls, idle[1]])
  }
  const { travel, x, z } = car.street
  assert.equal(roadName(car, city), junction.name)
  assert.ok(roadName(car, city) === streetNetwork().nearest(x, z).name)
  assert.ok(hangzhouNearest(x, z).distance > 29)
  assert.ok(car.speed > 6 && travel > 38 && travel < 42)
  assert.equal(followsRoute(city, car), false)
  assert.ok(returnToRing(r, car))
  assert.equal(car.street.travel, travel)
  assert.equal(car.speed, 0)
  assert.equal(followsRoute(city, car), true)
  assert.ok(hangzhouNearest(car.street.x, car.street.z).distance < 6)
})

test('rounding the ring at shared OSM nodes leaves continuous pavement in either direction', () => {
  for (const reversed of [false, true]) {
    const route = circuitFor(city.index, reversed),
      sign = reversed ? -1 : 1
    const car = makeRace(route, 1, { ...defaults, city: { tour: true, traffic: 'off' } }).cars[0]
    assert.ok(car.street)
    // West Huancheng Rd at Beishan St, and Qingchun Rd at Yan'an Rd.
    for (const [x, z] of [
      [534.4, -1159.6],
      [1172.4, -1333.3],
    ]) {
      const { s, distance } = hangzhouNearest(x, z)
      const src = route.at(sign * s)
      Object.assign(car, { distance: sign * s, speed: 7, yawRate: 0, slip: 0, jolt: 0 })
      Object.assign(car.street, {
        x: src.x,
        z: src.z,
        heading: Math.atan2(x * sign - src.x, src.z - z * sign),
      })
      for (let i = 0; i < Math.ceil((120 * distance) / 7); i++)
        driveStreet(route, car, car.street, 1 / 120)
      assert.ok(Math.hypot(car.street.x - x * sign, car.street.z - z * sign) < 0.1)
      assert.equal(car.jolt, 0)
    }
  }
})

test('crossing the seam and turning around in free drive never ends the session or awards a lap', () => {
  const r = solo(),
    car = r.cars[0]
  r.phase = 'racing'
  assert.ok(returnToRing(r, car, city.length - 1))
  car.speed = 10
  for (let n = 0; n < 40; n++) stepRace(r, idle)
  assert.ok(car.street && car.distance > city.length)
  assert.equal(car.finish, null)
  assert.equal(r.phase, 'racing')
  assert.deepEqual(car.lapTimes, [])
  car.street.heading += Math.PI
  assert.equal(followsRoute(city, car), false)
  for (let n = 0; n < 90; n++) stepRace(r, idle)
  assert.ok(car.distance < city.length && car.street.travel > 9)
  assert.equal(car.finish, null)
})

test('nine scenic departures preserve both trip meters, skip traffic and never change the other driver', () => {
  for (const reversed of [false, true]) {
    const course = circuitFor(city.index, reversed)
    const r = makeRace(course, 1, {
      ...defaults,
      mode: 'duel',
      duelOpponents: 4,
      city: { tour: true, traffic: 'heavy' },
    })
    assert.equal(r.cars.length, 2)
    r.phase = 'racing'
    const [a, b] = r.cars
    assert.ok(a.street && b.street)
    a.street.travel = 423
    b.street.travel = 129
    const before = driverPose(course, a)
    for (const [i, d] of [610, 2540, 5280, 5850, 8900, 10917, 24, 4103, 9606].entries()) {
      assert.ok(jumpToStop(r, 1, i))
      assert.deepEqual(driverPose(course, a), before)
      assert.equal(a.street.travel, 423)
      assert.equal(b.street.travel, 129)
      assert.ok(Math.abs(hangzhouDistance(b.distance, reversed) - d) < 41)
      assert.ok(b.street.edge < 0)
      assert.equal(!!b.street.lookout, ![1, 4].includes(i))
    }
    assert.equal(jumpToStop(r, 1, 9), false)
    assert.equal(jumpToStop(r, 2, 0), false)
    for (let n = 0; n < 6; n++) stepRace(r, [idle[0], { ...idle[1], gas: true }])
    assert.equal(b.street.lookout, undefined)
  }
})

test('blind spot warnings include passing traffic, and swap sides when the driver turns around', () => {
  const r = makeRace(city, 1, { ...defaults, mode: 'solo', city: { tour: true, traffic: 'normal' } })
  r.phase = 'racing'
  const car = r.cars[0],
    other = r.traffic[0],
    scan = blindSpots()
  assert.ok(car.street)
  Object.assign(other, { offset: car.offset + 3.75, distance: car.distance, speed: 10 })
  assert.deepEqual(scan(r, car), { left: 0, right: 2 })
  car.street.heading += Math.PI
  assert.deepEqual(scan(r, car), { left: 2, right: 0 })
  other.distance += 80
  assert.deepEqual(scan(r, car), { left: 0, right: 0 })
})

test('two cars on a side street use actual world separation for both spray and proximity', () => {
  const r = makeRace(city, 1, {
    ...defaults,
    weather: 'rain',
    mode: 'duel',
    city: { tour: true, traffic: 'off' },
  })
  r.phase = 'racing'
  const [a, b] = r.cars
  assert.ok(a.street && b.street)
  a.street.heading = 0
  Object.assign(b.street, { x: a.street.x, z: a.street.z - 6, heading: 0 })
  a.offset = b.offset = -50
  b.speed = 30
  assert.ok(incomingSpray(r, a) > 0)
  b.street.x += 3.8
  b.street.z += 6
  assert.equal(incomingSpray(r, a), 0)
  assert.deepEqual(blindSpots()(r, a), { left: 0, right: 2 })
})

test('tour and race links keep the selected density and reject a forged mode or unrelated course', () => {
  const link = westLakeVisit(defaults)
  assert.equal(link.circuit, city)
  assert.equal(link.rules.mode, 'solo')
  assert.equal(link.rules.city?.tour, true)
  assert.equal(cityOptions('tour', 'constructor'), undefined)
  assert.equal(cityOptions(true, 'normal'), undefined)
  const form = new FormData()
  for (const [k, v] of Object.entries({
    layout: String(city.index),
    direction: 'reverse',
    weather: 'rain',
    time: 'night',
    laps: '5',
    opponents: '3',
    difficulty: 'normal',
  }))
    form.set(k, v)
  for (const mode of ['race', 'tour'])
    for (const traffic of trafficLevels) {
      form.set('city-mode', mode)
      form.set('traffic', traffic)
      const url = shareLink('solo', form)
      assert.ok(url)
      const hash = new URL(url).hash
      const value = readShare(hash)
      assert.ok(value)
      assert.equal(value.circuit.reversed, true)
      assert.deepEqual(value.rules.city, { tour: mode === 'tour', traffic })
      assert.equal(value.laps, mode === 'tour' ? 1 : 5)
      assert.equal(sharedGrid({ rules: defaults, raceLaps: 3 }, value).laps, mode === 'tour' ? 3 : 5)
      assert.equal(readShare(`${hash}/extra`), undefined)
      assert.equal(
        readShare(hash.replace(encodeURIComponent(city.name), encodeURIComponent(circuits[0].name))),
        undefined,
      )
    }
  const timeTrial = makeRace(city, 1, { ...link.rules, mode: 'trial' })
  assert.equal(timeTrial.tour, false)
  assert.equal(timeTrial.traffic.length, 0)
  assert.equal(jumpToStop(timeTrial, 0, 0), false)
  const other = makeRace(circuits[0], 3, link.rules)
  assert.equal(other.tour, false)
  assert.equal(other.traffic.length, 0)
})

test('mainland and island triangulation preserves ponds inside West Lake', () => {
  const geometry = shorelineGeometry()
  const points = geometry.getAttribute('position'),
    index = geometry.index
  assert.ok(index)
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    const x = (points.getX(a) + points.getX(b) + points.getX(c)) / 3
    const z = (points.getY(a) + points.getY(b) + points.getY(c)) / 3
    assert.ok(!hangzhouInWater(x, z), `land covers lake at ${x},${z}`)
  }
  geometry.dispose()
})

test('replay cuts directly to each departure, even a change of heading without changing position', () => {
  const race = solo()
  const car = race.cars[0]
  race.phase = 'racing'
  assert.ok(car.street)
  const recorder = raceRecorder(race)
  car.street.heading += Math.PI * 2
  const oldHeading = car.street.heading
  const oldS = car.distance
  for (let i = 0; i < 9; i++) {
    race.elapsed = i / 30
    if (i === 3) returnToRing(race, car, car.distance)
    if (i === 6) jumpToStop(race, 0, 3)
    recorder.capture()
  }
  const clip = recorder.clip()
  assert.ok(clip)
  assert.equal(clip.sample(2.5 / 30).cars[0].street?.heading, oldHeading)
  assert.equal(clip.sample(5.5 / 30).cars[0].distance, oldS)
  assert.equal(clip.sample(6 / 30).cars[0].distance, car.distance)
  assert.equal(clip.sample(6 / 30).cars[0].street?.lookout, undefined)
})

test('both touring directions show a timed amber and red guide up to the painted line, then clear it', () => {
  const light = streetSignals[0]
  for (const reverse of [false, true]) {
    const route = circuitFor(city.index, reverse)
    const race = makeRace(route, 1, { ...defaults, mode: 'solo', city: { tour: true, traffic: 'off' } })
    const driver = race.cars[0]
    const cross = reverse ? -light.s : light.s
    assert.ok(returnToRing(race, driver, cross - stopLine - 38))
    const root = new Group()
    const guide = addGuide(root, route)
    const { geometry, material } = guide.mesh
    const heat = geometry.getAttribute('heat')
    const valueAt = (distance: number) =>
      heat.getX(Math.round((material.uniforms.start.value + distance) / route.step) * 2)
    for (const [phase, lamp, seconds, risk] of [
      [22.5, 'amber', 2, 0.5],
      [26, 'red', 10, 1],
    ] as const) {
      race.elapsed = phase - light.offset
      const signal = approachSignal(race, driver)
      assert.ok(signal)
      assert.equal(signal.lamp, lamp)
      assert.equal(signal.seconds, seconds)
      guide.show(driver, Infinity, signal)
      assert.ok(Math.abs(material.uniforms.end.value - 38) < 0.01)
      assert.equal(valueAt(32), risk)
      assert.equal(valueAt(1), 0)
    }
    driver.speed = 26
    guide.show(driver, Infinity, approachSignal(race, driver))
    assert.equal(valueAt(1), 1)
    assert.ok(driver.street)
    driver.street.road = '葛岭路'
    assert.equal(approachSignal(race, driver), undefined)
    driver.street.road = ''
    assert.ok(returnToRing(race, driver, cross))
    assert.equal(approachSignal(race, driver), undefined)
    assert.ok(returnToRing(race, driver, cross - stopLine - 38))
    race.elapsed = 36 - light.offset
    const green = approachSignal(race, driver)
    assert.equal(green, undefined)
    guide.show(driver, Infinity, green)
    assert.ok(material.uniforms.end.value > 100)
    assert.equal(valueAt(32), 0)
    disposeGroup(root)
    const timed = makeRace(route, 1, {
      ...defaults,
      mode: 'solo',
      city: { tour: false, traffic: 'normal' },
    })
    timed.cars[0].distance = cross - 32
    timed.elapsed = 26 - light.offset
    assert.equal(approachSignal(timed, timed.cars[0]), undefined)
  }
})

test('driving straight through side street mouths keeps the route, street name and red-light countdown', () => {
  for (const reversed of [false, true]) {
    const circuit = circuitFor(city.index, reversed)
    const race = makeRace(circuit, 1, {
      ...defaults,
      mode: 'solo',
      city: { tour: true, traffic: 'off' },
    })
    const car = race.cars[0]
    for (const light of streetSignals) {
      race.elapsed = 25 - light.offset
      const crossing = reversed ? -light.s : light.s
      for (const offset of [1.9, 5.65]) {
        for (let gap = 10; gap <= 150; gap++) {
          car.distance = crossing - gap
          car.offset = offset
          enterStreet(circuit, car)
          assert.ok(car.street)
          driveStreet(circuit, car, car.street, 0)
          assert.equal(car.street.road, '', `${light.name} ${reversed} ${offset} ${gap}`)
          assert.ok(followsRoute(circuit, car))
          assert.equal(approachSignal(race, car)?.lamp, 'red')
        }
      }
    }
  }
})

test('angled approaches to a bus stop keep the front bumper short of the waiting passengers', () => {
  for (const reversed of [false, true]) {
    const route = circuitFor(city.index, reversed)
    const sign = reversed ? -1 : 1
    for (const model of garage) {
      const race = makeRace(route, 1, {
        ...defaults,
        mode: 'solo',
        vehicles: [model, defaults.vehicles[1]],
        city: { tour: true, traffic: 'off' },
      })
      const car = race.cars[0]
      for (const angle of [0.55, 1.1, Math.PI / 2]) {
        car.distance = 2536.92 * sign
        car.offset = 5.65 * sign
        car.yawRate = car.slip = 0
        enterStreet(route, car)
        assert.ok(car.street)
        car.street.heading += angle * sign
        car.speed = 8
        for (let i = 0; i < 60; i++) {
          driveStreet(route, car, car.street, 1 / 120)
          const corner = driverPose(route, car, car.spec.length / 2, (sign * car.spec.width) / 2)
          assert.ok(
            hangzhouNearest(corner.x * sign, corner.z * sign).distance < 9.43,
            `${model} at ${angle}${reversed ? ' reverse' : ''}`,
          )
        }
      }
    }
  }
})

test('district maps use north-up road geometry and show the same junctions in either direction', () => {
  const streets = [false, true].map((reverse) => {
    const r = makeRace(circuitFor(city.index, reverse), 1, {
      ...defaults,
      mode: 'duel',
      city: { tour: true, traffic: 'off' },
    })
    const near = streetDetail(r, 0)
    assert.match(near, />P1</)
    assert.match(near, />P2</)
    const road = streetDetail(r, 0, 2540)
    assert.match(road, /延安路|Yan.an Road/)
    assert.match(road, /100 m/)
    assert.doesNotMatch(road, /NaN|undefined|Infinity/)
    r.elapsed = 25
    assert.notEqual(road, streetDetail(r, 0, 2540))
    return road
  })
  assert.equal(streets[0], streets[1])
})
