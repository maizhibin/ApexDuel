import type { PerspectiveCamera } from 'three'
import { barrier, clamp } from '../game/circuit.ts'
import type { Race } from '../game/race.ts'
import { type Orbit, photoCamera } from './photo-camera.ts'

export const angles = ['trackside', 'follow', 'aerial', 'front'] as const
export type Shot = { driver: number; angle: (typeof angles)[number]; photo?: Orbit }
type RoadPoint = ReturnType<Race['circuit']['at']>

// Fixed broadcast stations pan with the subject. Use closer spacing on
// crests and tight turns, where a distant camera would see a wall or hill.
function station(race: Race, distance: number) {
  const { at } = race.circuit
  const zone = Math.floor((distance + 67) / 80)
  const start = zone * 80 - 67
  const a = at(start + 8)
  const b = at(start + 40)
  const c = at(start + 72)
  const bend = Math.max(Math.abs(a.bend), Math.abs(b.bend), Math.abs(c.bend))
  const rise = Math.max(Math.abs(a.grade - b.grade), Math.abs(b.grade - c.grade))
  const split = bend > 0.024 ? 3 : bend > 0.011 || rise > 0.05 ? 2 : 1
  const span = 80 / split
  const section = Math.floor((distance - start) / span)
  const anchor = start + (section + 0.78) * span
  const curve = at(anchor - span * 0.36).bend
  const side = Math.abs(curve) > 0.003 ? -Math.sign(curve) : (zone + section) % 2 ? 1 : -1
  return at(anchor, (barrier - 0.8) * side)
}

// Lift a virtual camera crane just enough to see over the roof of a car
// crossing the line of sight. Ease it out on both edges of the sight line.
function clearance(race: Race, driver: number, eye: RoadPoint, target: RoadPoint) {
  const dx = eye.x - target.x
  const dz = eye.z - target.z
  const gap = Math.max(1, Math.hypot(dx, dz))
  let height = 0
  for (const rival of race.cars) {
    if (rival.id === driver || (rival.finish !== null && !rival.speed)) continue
    const p = race.circuit.at(rival.distance + rival.coast, rival.offset)
    const x = p.x - target.x
    const z = p.z - target.z
    const along = (x * dx + z * dz) / gap
    const across = Math.abs(x * dz - z * dx) / gap
    if (across >= 3.8 || along <= 0 || along >= gap + 2) continue
    const edge = clamp(Math.min(along / 4, (gap + 2 - along) / 3, (3.8 - across) / 2.35), 0, 1)
    const roof =
      1.08 + Math.max(0, p.height - target.height - ((eye.height - target.height) * along) / gap)
    height = Math.max(height, edge * edge * (3 - 2 * edge) * (0.7 + (roof * gap) / Math.max(4.6, along)))
  }
  return height
}

// Poses depend only on this snapshot, never on the preceding display frame.
// A seek, repeated cut or backward step therefore reproduces the same shot.
export function replayCamera(
  cam: PerspectiveCamera,
  race: Race,
  { driver, angle, photo }: Shot,
  aspect: number,
) {
  if (photo) return photoCamera(cam, race, driver, photo, aspect)
  const car = race.cars[driver]
  const { at } = race.circuit
  const distance = car.distance + car.coast
  const lane = car.offset
  const target = at(distance, lane)
  const side = driver % 2 ? -1 : 1
  let eye = target
  let look = target
  let height = 2
  let width = 8.1
  let span = 4.85
  let lead = 0
  if (angle === 'trackside') {
    eye = station(race, distance)
    const gap = Math.hypot(eye.x - target.x, eye.z - target.z)
    const across = Math.abs((eye.x - target.x) * target.tz - (eye.z - target.z) * target.tx)
    const broadside = clamp(across / Math.max(1, gap), 0, 1)
    height = 1.8 + Math.max(0, 6 - gap) * 0.86
    width = 5.6 + 3.6 * broadside + 0.045 * gap
    span = 4.55 + 0.033 * gap
    lead = 0.65 * broadside
  } else if (angle === 'aerial') {
    eye = at(distance - 13, -8.8 * side)
    height = 16.5
    look = at(distance + 2.8, lane * 0.65)
    width = 23
    span = 21
  } else {
    const front = angle === 'front'
    eye = at(distance + (front ? 7.7 : -7.5), lane * 0.62 + side * (front ? -2.65 : 2.55))
    height = front ? 1.71 : 2.18
    look = at(distance + (front ? -0.25 : 0.15), lane + car.yaw * 0.25)
  }
  if (angle !== 'aerial') height = Math.max(height, clearance(race, driver, eye, target))
  cam.position.set(eye.x, eye.height + height, eye.z)
  const x = look.x + lead * target.tx
  const y = look.height + (car.model === 'formula' ? 0.45 : 0.61)
  const z = look.z + lead * target.tz
  const depth = Math.hypot(x - eye.x, y - cam.position.y, z - eye.z)
  // A shoulder-hugging car may pass almost underneath the camera. Open
  // the lens with the tilt so its full length stays in the frame.
  if (angle === 'trackside') span = Math.max(span, 3.1 + (7.1 * Math.abs(y - cam.position.y)) / depth)
  // Hold a minimum horizontal field on phones. Reserve some foreground
  // below the car so the transport never covers its wheels.
  const tangent = Math.max(span, width / aspect) / (2 * depth)
  cam.aspect = aspect
  cam.fov = (360 / Math.PI) * Math.atan(tangent)
  cam.updateProjectionMatrix()
  cam.lookAt(x, y, z)
  cam.rotateX(-Math.atan(0.16 * tangent))
}
