import { Group, type Texture } from 'three'
import { type Circuit, circuitFor } from '../game/circuit.ts'
import { driverPose } from '../game/city-drive.ts'
import type { Race } from '../game/race.ts'
import { cityBlocks } from './city-blocks.ts'
import { cityGardens } from './city-gardens.ts'
import { cityRoads } from './city-roads.ts'
import { citySignals } from './city-signals.ts'
import { citySigns } from './city-signs.ts'
import { cityTerrain } from './city-terrain.ts'
import { cityTraffic } from './city-traffic.ts'
import { cityWalkers } from './city-walkers.ts'
import { solid } from './graphics.ts'
import type { Surfaces } from './surfaces.ts'
import { westLakeLandmarks } from './west-lake-landmarks.ts'

export function cityWorld(root: Group, circuit: Circuit, mat: Surfaces, trees: Texture) {
  const map = new Group()
  map.rotation.y = circuit.reversed ? Math.PI : 0
  root.add(map)
  const forward = circuitFor(circuit.index)
  const terrain = cityTerrain(map, mat)
  const sectors = [
    ...cityRoads(map, forward, mat),
    ...cityGardens(map, forward, mat, trees),
    ...cityBlocks(map, mat),
  ]
  const lamps = solid()
  lamps.name = 'city-glow'
  sectors.push(citySigns(map, forward, mat, lamps))
  root.add(westLakeLandmarks(circuit, lamps, trees))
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
    lamps.color.setScalar(race.sky.night ? 2.1 : race.sky.dusk ? 1.36 : 0.62)
    terrain(race, motion)
    signals(race)
    traffic(race.traffic, race.sky, drivers)
    walkers(focus, race, motion)
  }
}
