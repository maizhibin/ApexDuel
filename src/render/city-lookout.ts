import { MathUtils, type PerspectiveCamera, Vector3 } from 'three'
import { clamp } from '../game/circuit.ts'
import type { driverPose, StreetState } from '../game/city-drive.ts'

const projected = new Vector3()

// A scenic stop frames the parked car and the selected lakeside landmark.
// Orbit only the camera, leaving the driver's heading ready for departure.
export function lookoutCamera(
  cam: PerspectiveCamera,
  point: ReturnType<typeof driverPose>,
  lane: number,
  sight: NonNullable<StreetState['lookout']>,
  aspect: number,
) {
  const dx = sight.x - point.x,
    dz = sight.z - point.z
  const range = Math.max(1, Math.hypot(dx, dz))
  // Keep the orbit above the 3.23 m buses. Limit how far we reach into
  // the adjacent lane or, for an outer-lane stop, towards the trees.
  const pull = 7.8
  const side = (point.tx * dz - point.tz * dx) / range
  const towardKerb = clamp(6.35 - lane, 0, 2.85)
  const lateral = clamp(side * pull, -towardKerb, 5.35)
  const facing = point.tx * dx + point.tz * dz < 0 ? -1 : 1
  const back = facing * Math.sqrt(pull ** 2 - lateral ** 2)
  const x = point.tx * back - point.tz * lateral
  const z = point.tz * back + point.tx * lateral
  cam.position.set(point.x - x, point.height + 4.2, point.z - z)
  cam.aspect = aspect
  // Frame both subjects, allowing for the angle between them.
  const rise = Math.min(0.09, (0.36 * sight.height) / range)
  cam.lookAt(
    point.x + 0.4 * ((dx / range) * pull - x),
    point.height + 2.02 + 4.1 * rise,
    point.z + 0.4 * ((dz / range) * pull - z),
  )
  // Fit the roof and both bumpers in camera space. Even at the same
  // viewpoint, the oblique angle differs between the two parking lanes.
  cam.updateMatrixWorld()
  let tangent = Math.max(0.57, 0.4 / aspect)
  function fit(x: number, y: number, z: number) {
    const p = projected.set(x, y, z).applyMatrix4(cam.matrixWorldInverse)
    tangent = Math.max(tangent, Math.max(Math.abs(p.x) / aspect, Math.abs(p.y)) / (-p.z * 0.86))
  }
  fit(sight.x, 0, sight.z)
  fit(sight.x, sight.height, sight.z)
  for (const front of [-2.68, 2.68]) {
    for (const side of [-1.16, 1.16]) {
      const cx = point.x + point.tx * front - point.tz * side
      const cz = point.z + point.tz * front + point.tx * side
      fit(cx, point.height - 0.06, cz)
      fit(cx, point.height + 1.55, cz)
    }
  }
  cam.fov = MathUtils.radToDeg(2 * Math.atan(tangent))
  cam.updateProjectionMatrix()
}
