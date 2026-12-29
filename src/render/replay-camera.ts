import type { PerspectiveCamera } from 'three'
import { clamp } from '../game/circuit.ts'
import { driverPose } from '../game/city-drive.ts'
import type { Race } from '../game/race.ts'
import { gapTo, type shotAt } from '../game/replay-director.ts'
import { type Orbit, photoCamera } from './photo-camera.ts'
import { clearTraffic } from './traffic-camera.ts'

export const angles = ['trackside', 'follow', 'aerial', 'front', 'director'] as const
// Fraction of a viewport left for the action beside or above the timing card.
export type Stage = { width: number; height: number; time?: number; lane?: number }
export type Shot = {
  stage?: Stage
  driver: number
  angle: (typeof angles)[number]
  photo?: Orbit
  take?: ReturnType<typeof shotAt>
}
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
  return at(anchor, (race.circuit.vergeAt(anchor, side).wall - 0.8) * side)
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
    const p = driverPose(race.circuit, rival)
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
  { driver, angle, photo, take, stage }: Shot,
  aspect: number,
) {
  if (photo) return photoCamera(cam, race, driver, photo, aspect)
  const car = race.cars[driver]
  const distance = car.distance + car.coast
  const lane = car.street ? 0 : car.offset
  const at = car.street
    ? (s: number, x: number) => driverPose(race.circuit, car, s - distance, x)
    : race.circuit.at
  const target = at(distance, lane)
  const side = driver % 2 ? -1 : 1
  let eye = target
  let look = target
  let height = 2
  let width = 8.1
  let span = 4.85
  let lead = 0
  // Rotate the camera arm with the chassis, even when track progress
  // reverses. Sample the road beneath it for grade and bank on a bend.
  function mounted(reach: number, shoulder: number, aim = 0) {
    const cos = Math.cos(car.yaw)
    const sin = Math.sin(car.yaw)
    const along = reach * cos - shoulder * sin
    const across = reach * sin + shoulder * cos
    const x = target.x + target.tx * along - target.tz * across
    const z = target.z + target.tz * along + target.tx * across
    const scale = clamp(1 - target.bend * (lane + across / 2), 0.55, 1.5)
    const floor = at(distance + along / scale, lane + across)
    eye = { ...floor, x, z, height: Math.max(floor.height, race.circuit.groundAt(x, z)) }
    if (aim) look = at(distance + aim * cos, lane + aim * sin)
  }
  if (stage?.time !== undefined) {
    // Three shots on the same recorded path: pursuit, a wheel-height dolly
    // across the stripe, then a rising arm following the acceleration away.
    const t = stage.time
    const shoulder = (stage.lane ?? lane) >= 0 ? 1 : -1
    const edge = Math.max(0.6, race.circuit.vergeAt(distance, shoulder).wall - Math.abs(lane) - 1)
    if (t < 0.72) {
      mounted(-8.8 + 3 * t, shoulder * Math.min(edge, 2.1 + 2.8 * t))
      height = 2.1 - 1.85 * t
      width = 8.4 - t
      span = 4.9 - t
    } else if (t < 2.8) {
      const u = (t - 0.72) / 2.08
      const arc = 0.2 + u * 0.98
      const radius = 9 - 1.25 * u
      const side = Math.min(edge, radius * Math.sin(arc))
      mounted(Math.sqrt(radius * radius - side * side), side * shoulder)
      height = 1.5 - 1.12 * u
      width = 6.65 + 0.9 * u
      span = 5.2
    } else {
      const u = t - 2.8
      mounted(-6.8 - u * 6, -shoulder * (3.9 - 2 * u))
      height = 1.6 + 4.1 * u
      width = 7.6 + u * 5
      span = 4.7 + u * 3
    }
  } else if (car.street && angle === 'director') {
    const move = Math.sin(race.elapsed * 0.24)
    eye = at(distance - 8 + move * 1.4, side * (1.1 + move * 1.5))
    height = 2.3 + 1.2 * move
    look = at(distance + 1.7, 0)
    width = 10
    span = 6
  } else if (angle === 'director' && take) {
    const { cut, progress: t } = take
    const sign = cut.side
    if (cut.kind === 'duel') {
      // Keep the same two drivers throughout one shot, letting the frame
      // return to the selected car smoothly if its rival pulls away.
      const rival = race.cars[cut.rival]
      const gap = gapTo(car, rival, race.circuit.length)
      const separation = rival.offset - lane
      const weight = clamp((19 - Math.hypot(gap, separation)) / 9, 0, 1)
      const middle = distance + gap * weight * 0.5
      const across = lane + separation * weight * 0.5
      eye = at(middle - 11 + 1.4 * t, across * 0.55 + sign * (5 - 3 * t))
      look = at(middle + 0.4, across)
      const spread = Math.hypot(gap, separation) * weight
      height = 8 + 3 * t + spread * 0.22
      width = 11 + spread * 1.12
      span = 9.8 + spread * 1.2
    } else if (cut.kind === 'finish') {
      // Follow at a distance on approach, then settle onto the finish
      // gantry. A long telephoto shot could lose a car behind a crest.
      const range = cut.line - distance
      const reach = Math.abs(range)
      const travel = reach < 28 ? reach : 28 + 16 * Math.tanh((reach - 28) / 16)
      const along = distance + Math.sign(range) * travel + 1.4
      eye = at(along, (race.circuit.vergeAt(along, sign).wall - 0.65) * sign)
      const gap = Math.hypot(eye.x - target.x, eye.z - target.z)
      height = 3.7 + Math.max(0, 6 - gap)
      width = 10.4 + 0.03 * gap
      span = 6.4 + 0.018 * gap
    } else if (cut.kind === 'crane') {
      eye = at(distance - 12 + t * 5, sign * (8 - 3 * t))
      look = at(distance + 2, lane * 0.8)
      height = 17 - 8 * t
      width = 22 - 7 * t
      span = 21 - 8 * t
    } else {
      const front = cut.kind === 'front'
      const brake = cut.kind === 'brake'
      const offset = brake ? 5.4 - 2 * t : 1.1 + 3.1 * t
      mounted(front ? 9.2 - 2 * t : -7.4 - 1.6 * t, sign * offset)
      height = brake ? 2.4 + 3.1 * t : 1.55 + 0.8 * t
      width = brake ? 10.4 : 8.9
      span = brake ? 7.2 + 1.5 * t : 5.2
    }
  } else if (angle === 'trackside') {
    eye = car.street ? at(distance + 7, -4.5 * side) : station(race, distance)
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
    mounted(front ? 7.7 : -7.5, side * (front ? -2.65 : 2.55), front ? -0.25 : 0.15)
    height = front ? 1.71 : 2.18
  }
  if (angle !== 'aerial') height = Math.max(height, clearance(race, driver, eye, target))
  if (take?.cut.low) height = Math.min(height, 3.65)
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
  const frameWidth = stage?.width ?? 1
  const frameHeight = stage?.height ?? 1
  const tangent = Math.max(span / frameHeight, width / (aspect * frameWidth)) / (2 * depth)
  cam.aspect = aspect
  cam.fov = (360 / Math.PI) * Math.atan(tangent)
  cam.updateProjectionMatrix()
  cam.lookAt(x, y, z)
  if (stage) {
    // Shift the lens instead of aiming away from the car. This preserves
    // the perspective of the wheels even on narrow split-screen displays.
    cam.projectionMatrix.elements[8] = frameWidth - 1
    cam.projectionMatrix.elements[9] = frameHeight * (stage.time === undefined ? 1.12 : 1.26) - 1
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  } else cam.rotateX(-Math.atan(0.16 * tangent))
  clearTraffic(cam, race, target)
}
