import { Group, type Texture } from 'three'
import { type Circuit, circuitFor } from '../game/circuit.ts'
import { driverPose } from '../game/city-drive.ts'
import type { Race } from '../game/race.ts'
import { promenade } from './beishan-shore.ts'
import { planeAvenue } from './beishan-trees.ts'
import { cityBlocks } from './city-blocks.ts'
import { cityGardens } from './city-gardens.ts'
import { cityRoads } from './city-roads.ts'
import { citySignals } from './city-signals.ts'
import { citySigns } from './city-signs.ts'
import { cityTerrain } from './city-terrain.ts'
import { cityTraffic } from './city-traffic.ts'
import { cityWalkers } from './city-walkers.ts'
import { solid } from './graphics.ts'
import { lakeReflections } from './lake-reflections.ts'
import type { Surfaces } from './surfaces.ts'
import { westLakeLandmarks } from './west-lake-landmarks.ts'
import type { Loop } from './west-lake-loop.ts'

export function cityWorld(root: Group, circuit: Circuit, mat: Surfaces, trees: Texture, loop: Loop) {
  const map = new Group()
  map.rotation.y = circuit.reversed ? Math.PI : 0
  root.add(map)
  const forward = circuitFor(circuit.index)
  const terrain = cityTerrain(map, mat, loop)
  const { avenue } = loop
  const sectors = [
    ...cityRoads(map, forward, mat, loop),
    ...cityGardens(map, forward, mat, loop),
    ...cityBlocks(map, mat, loop),
    planeAvenue(map, forward, avenue),
    ...promenade(map, forward, avenue),
  ]
  const lamps = solid()
  lamps.name = 'city-glow'
  sectors.push(citySigns(map, forward, mat, lamps))
  const landmarks = westLakeLandmarks(circuit, lamps, trees, loop)
  root.add(landmarks)
  const reflections = lakeReflections(landmarks, loop.compact)
  // The roads and landmark groups are fixed in the circuit's forward or
  // reversed frame. Only visibility, materials and instance data change.
  // Bake those world matrices before attaching signals, walkers and cars.
  for (const group of [map, landmarks]) {
    group.updateWorldMatrix(true, true)
    group.traverse((part) => {
      part.matrixAutoUpdate = false
      part.matrixWorldAutoUpdate = false
    })
  }
  const signals = citySignals(map, forward, mat)
  const walkers = cityWalkers(map, forward, mat)
  const traffic = cityTraffic(root, circuit)
  const sign = circuit.reversed ? -1 : 1
  return (race: Race, subject?: number, motion = true) => {
    const drivers = subject === undefined ? race.cars.slice(0, race.humans) : [race.cars[subject]]
    const focus = drivers.map((car) => {
      const p = driverPose(circuit, car)
      return { x: p.x * sign, z: p.z * sign }
    })
    for (const update of sectors) update(focus)
    avenue.lotus.visible = loop.lotus.visible = !race.sky.snow
    lamps.color.setScalar(race.sky.night ? 2.1 : race.sky.dusk ? 1.36 : 0.62)
    terrain(race, motion)
    reflections(race, motion)
    signals(race)
    traffic(race.traffic, race.sky, drivers)
    walkers(focus, race, motion)
  }
}
