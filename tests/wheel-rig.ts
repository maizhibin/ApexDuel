import * as THREE from 'three'
import { type Model, vehicles } from '../src/game/vehicles.ts'
import { halfTrack } from '../src/render/wheels.ts'

// Match the four transforms in the live and ghost meshes without building a car or a canvas.
export function rig(model: Model) {
  const body = model === 'formula' ? undefined : vehicles[model]
  const wheels = [-1, 1].flatMap((side) =>
    [true, false].map((front) => {
      const hub = new THREE.Group()
      hub.position.x = side * halfTrack(body, front)
      hub.position.z = front ? -vehicles[model].front : vehicles[model].rear
      return hub
    }),
  )
  const group = new THREE.Group()
  const frame = new THREE.Group()
  group.add(frame, ...wheels)
  return { group, frame, wheels, body }
}
