import type { PerspectiveCamera } from 'three'
import { clamp } from '../game/circuit.ts'
import { driverPose } from '../game/city-drive.ts'
import type { Car, Race } from '../game/race.ts'

export const formats = ['原屏', '横幅', '竖幅'] as const
export type Format = (typeof formats)[number]
export function photoSize(format: Format, width: number, height: number) {
  const aspect = format === '横幅' ? 16 / 9 : format === '竖幅' ? 9 / 16 : width / height
  // Keep the long edge independent of display density. Even a square fits
  // under the renderer's 3.8 megapixel limit.
  return {
    width: Math.max(1, Math.round(1920 * Math.min(1, aspect))),
    height: Math.max(1, Math.round(1920 * Math.min(1, 1 / aspect))),
  }
}

export function initialOrbit(car: Car) {
  return { angle: car.offset > 0 ? -39 : 39, pitch: 10, zoom: 1, x: 0, y: 0 }
}
export type Orbit = ReturnType<typeof initialOrbit>
export function adjust(orbit: Orbit, dx: number, dy: number, zoom = 1) {
  orbit.angle = (orbit.angle + dx) % 360
  orbit.pitch = clamp(orbit.pitch + dy, -4, 76)
  const next = clamp(orbit.zoom * zoom, 0.55, 3.5)
  orbit.x *= next / orbit.zoom
  orbit.y *= next / orbit.zoom
  orbit.zoom = next
}

export function pan(orbit: Orbit, dx: number, dy: number) {
  const limit = 0.38 * orbit.zoom
  orbit.x = clamp(orbit.x + dx, -limit, limit)
  orbit.y = clamp(orbit.y + dy, -limit, limit)
}

const rad = Math.PI / 180
export function photoCamera(
  cam: PerspectiveCamera,
  race: Race,
  id: number,
  orbit: Orbit,
  aspect: number,
) {
  const car = race.cars[id]
  const distance = car.distance + car.coast
  const p = driverPose(race.circuit, car)
  const bearing = orbit.angle * rad + car.yaw
  const pitch = orbit.pitch * rad
  const radius = 7.8 / Math.sqrt(orbit.zoom)
  const floor = Math.cos(pitch) * radius
  const dx = floor * Math.sin(bearing)
  const dz = floor * Math.cos(bearing)
  // Orbit in road coordinates. When pushed against the rail, trade the
  // unavailable lateral travel for height instead of passing through it.
  const edge = race.circuit.vergeAt(distance, car.offset + dx).wall - 0.65
  const lane = car.street ? car.offset + dx : clamp(car.offset + dx, -edge, edge)
  const s = distance + dz / clamp(1 - p.bend * (lane + car.offset) * 0.5, 0.55, 1.5)
  const eye = driverPose(race.circuit, car, s - distance, lane - car.offset)
  const aim = car.model === 'formula' ? 0.43 : 0.64
  const lift = Math.sqrt(Math.max(0, dx * dx - (lane - car.offset) ** 2))
  let height = Math.max(0.25, aim + Math.sin(pitch) * radius, lift)
  // Keep a low camera outside a neighbouring cockpit in a tight pack.
  const run = Math.hypot(eye.x - p.x, eye.z - p.z)
  if (run > 1) {
    for (const rival of race.cars) {
      if (rival.id === id || (rival.finish !== null && !rival.speed)) continue
      const q = driverPose(race.circuit, rival)
      const x = q.x - p.x
      const z = q.z - p.z
      const along = (x * (eye.x - p.x) + z * (eye.z - p.z)) / run
      const across = Math.abs(x * (eye.z - p.z) - z * (eye.x - p.x)) / run
      const overlap = clamp(
        Math.min((run + 2.6 - along) / 1.4, (2.8 - across) / 1.25, along / 2.2),
        0,
        1,
      )
      height = Math.max(height, overlap * (aim + (1.4 * run) / Math.max(2.1, along)))
    }
  }
  const floorY = Math.max(eye.height + height, race.circuit.groundAt(eye.x, eye.z) + 0.2)
  cam.position.set(eye.x, floorY, eye.z)
  const depth = Math.hypot(run, cam.position.y - p.height - aim)
  const tilt = Math.abs(cam.position.y - p.height - aim) / depth
  const span = Math.max(
    3.56 + Math.max(0, tilt - 0.18) * 4.6 + Math.min(1.15, lift * 0.24),
    (5.1 + 1.87 * Math.abs(Math.sin(orbit.angle * rad))) / aspect,
  )
  cam.aspect = aspect
  cam.fov = (2 / rad) * Math.atan(span / (2 * depth * orbit.zoom))
  cam.updateProjectionMatrix()
  // A lens shift keeps the perspective of a detail shot intact. Rebuild
  // from the original projection each time so returning to replay is exact.
  cam.projectionMatrix.elements[8] = -2 * orbit.x
  cam.projectionMatrix.elements[9] = 2 * orbit.y
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  cam.lookAt(p.x, p.height + aim, p.z)
}
