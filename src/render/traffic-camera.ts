import { MathUtils, type PerspectiveCamera, Vector3 } from 'three'
import { clamp, type Point, wrap } from '../game/circuit.ts'
import { trafficPoint } from '../game/city-traffic.ts'
import type { Race } from '../game/race.ts'

const roof = { bus: 3.23, suv: 1.73, taxi: 1.66, sedan: 1.49 }
const axis = new Vector3()

function ease(value: number) {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

// A following bus can stop around the chase camera itself. Swing the camera
// up around the car, turning the lens by the same angle so the subject
// stays put in the frame. The pose depends only on the current replay sample.
export function clearTraffic(cam: PerspectiveCamera, race: Race, target: Point & { height: number }) {
  if (race.circuit.series !== 'city' || !race.traffic.length) return
  const dx = cam.position.x - target.x,
    dz = cam.position.z - target.z
  const span = Math.hypot(dx, dz)
  if (span < 0.01) return
  const ux = dx / span,
    uz = dz / span
  const focus = target.height + 0.61
  const rise = cam.position.y - focus
  const pitch = Math.atan2(rise, span)
  let lift = 0
  for (const car of race.traffic) {
    // Cull in world space: a free driver and a passing car need not share
    // a road. Only interpolate a traffic pose within one camera arm + lane.
    const road = car.branch ?? race.circuit
    const i = Math.floor(wrap(car.distance, road.length) / road.step)
    const q = road.samples[i] ?? road.samples[0]
    if (Math.abs(q.x - target.x) > span + 21 || Math.abs(q.z - target.z) > span + 21) continue
    const p = trafficPoint(race.circuit, car)
    const x = p.x - target.x,
      z = p.z - target.z
    const yaw = Math.atan2(p.tx, -p.tz) + car.yaw
    const tx = Math.sin(yaw),
      tz = -Math.cos(yaw)
    const w = car.width / 2,
      l = car.length / 2
    // Project the oriented silhouette on the horizontal viewing segment.
    // Fade across its edges, and start rising before the roof reaches us.
    const cross = tx * uz - tz * ux
    const sin = Math.abs(cross),
      cos = Math.abs(tx * ux + tz * uz)
    const side = Math.abs(x * uz - z * ux) - w * cos - l * sin
    const along = x * ux + z * uz
    const half = l * cos + w * sin
    const margin = 1 + 2.4 * sin
    if (side >= margin + 0.06 || along + half <= 0 || along - half >= span + 6) continue
    const across = tx * z - tz * x
    const halfSight = (span + 6) / 2
    const miss = Math.abs(across - cross * halfSight) - w - sin * halfSight
    if (miss >= 1.06) continue
    // A diagonal shot may only clip the rear corner of a bus sitting
    // alongside. Use the entry distance on both body axes, easing around
    // a grazing ray to avoid swinging up on every pass in the next lane.
    const near = Math.max(
      along - half,
      (Math.abs(x * tx + z * tz) - l - 0.3) / Math.max(0.18, cos),
      (Math.abs(across) - w - 0.3) / Math.max(0.18, sin),
    )
    const weight =
      ease(Math.min(1.06 - miss, (margin + 0.06 - side) / margin)) *
      ease((along + half) / 2) *
      ease((span + 6 - near) / 6)
    const top = p.height + roof[car.kind] + Math.abs(p.grade) * l
    const angle = Math.atan2(top + 0.21 - focus, Math.max(0.86, near - 1.25))
    lift = Math.max(lift, (angle - pitch) * weight)
  }
  if (lift <= 0) return
  const arm = Math.hypot(span, rise)
  const reach = arm * Math.cos(pitch + lift)
  cam.position.set(target.x + reach * ux, focus + arm * Math.sin(pitch + lift), target.z + reach * uz)
  cam.rotateOnWorldAxis(axis.set(-uz, 0, ux), lift)
  // A steep shot shows more of the car's length. Open a tight broadcast
  // lens just enough to keep the bumpers and spoiler inside the frame.
  const tangent = Math.tan(MathUtils.degToRad(cam.fov) / 2)
  const extra = ease((lift - 0.22) / 0.8) * Math.max(0, 3.7 / arm - tangent)
  if (extra > 0) {
    cam.fov = MathUtils.radToDeg(2 * Math.atan(tangent + extra))
    cam.updateProjectionMatrix()
  }
}
