import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { makeRace } from '../src/game/race.ts'
import { shotAt } from '../src/game/replay-director.ts'
import { replayCamera, type Shot } from '../src/render/replay-camera.ts'

test('follow and front shots keep the same chassis-relative angle throughout a turn and seek', () => {
  const cam = new PerspectiveCamera()
  for (const circuit of [circuits[0], circuitFor(7, true), circuits[10]]) {
    const race = makeRace(circuit, 2)
    const [car, rival] = race.cars
    rival.finish = 1
    const turn = circuit.samples.reduce(
      (best, p, i) => (Math.abs(p.bend) > Math.abs(circuit.samples[best].bend) ? i : best),
      0,
    )
    for (const distance of [-2, turn * circuit.step]) {
      car.distance = distance
      car.offset = 2
      const p = circuit.at(distance, car.offset)
      for (const kind of ['follow', 'front', 'chase'] as const) {
        const shot: Shot =
          kind === 'chase'
            ? { driver: 0, angle: 'director', take: shotAt([{ kind, side: 1, start: 0, end: 3 }], 1) }
            : { driver: 0, angle: kind }
        const initial = new Vector3()
        for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI, -Math.PI, 4 * Math.PI]) {
          car.yaw = yaw
          replayCamera(cam, race, shot, 16 / 9)
          cam.updateMatrixWorld()
          const dx = cam.position.x - p.x
          const dz = cam.position.z - p.z
          const heading = Math.atan2(p.tx, -p.tz) + yaw
          const along = dx * Math.sin(heading) - dz * Math.cos(heading)
          assert.ok((kind === 'front' ? along : -along) > 6, `${kind} ${yaw} ${along}`)
          assert.ok(cam.position.y > circuit.groundAt(cam.position.x, cam.position.z))
          const aim = new Vector3(p.x, p.height + 0.55, p.z).project(cam)
          assert.ok(Math.abs(aim.x) < 0.1 && Math.abs(aim.y) < 0.4)
          if (yaw === 0) initial.copy(aim)
          if (yaw === 4 * Math.PI) assert.ok(initial.distanceTo(aim) < 1e-8)
        }
      }
    }
  }
})
