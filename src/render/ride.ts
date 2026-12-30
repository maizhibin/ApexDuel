import { type Object3D, Vector3 } from 'three'
import { asphaltEdge, type Circuit, clamp, type RoadSample } from '../game/circuit.ts'
import { kerbProfile } from '../game/cross-section.ts'
import type { Car } from '../game/race.ts'
import { roadForces, wheelLoad } from '../game/road-forces.ts'
import { rollWheels, suspension, tyreWidth } from './wheels.ts'

type Assembly = { group: Object3D; frame: Object3D; wheels: readonly Object3D[] }
type Pose = Pick<Car, 'distance' | 'offset' | 'yaw' | 'rack'> &
  Partial<Pick<Car, 'coast' | 'spin' | 'rearSpin'>>

// Match the normal load used by the tyres. Only motion along the road
// compresses the springs in a banked turn or unloads them over a crest.
export function compression(p: RoadSample, car: Pick<Car, 'yaw' | 'speed' | 'slip'>) {
  const along = car.speed * Math.cos(car.yaw) - car.slip * Math.sin(car.yaw)
  return 0.03 * (wheelLoad(roadForces(p), along * along) - 1)
}

// Project the kerb onto the suspension axis. On the speedway the hub moves
// sideways as it rises, especially on the short, steep back of the kerb.
function support(x: number, halfWidth: number, slope: number, radius: number, diagonal: number) {
  const { lip, height, crest, end } = kerbProfile
  const peak = crest - slope * height
  const d = clamp(peak, x - halfWidth, x + halfWidth)
  if (d <= 0) return lip * clamp(1 + d / 0.05, 0, 1)
  if (d <= peak) return lip + (height - lip) * (d / peak)
  // A sliding wheel rolls over the steep drop on the arc of the tread.
  // Its tangent can touch the ramp or stop at the crest.
  const drop = height / (end - peak)
  const m = diagonal * drop * normal.y
  const run = diagonal ? Math.min((d - peak) / diagonal, (radius * m) / Math.sqrt(1 + m * m)) : 0
  const rise = radius - Math.sqrt(radius * radius - run * run)
  return Math.max(0, (end - d + run * diagonal) * drop - rise / normal.y)
}

const contact = new Vector3()
const normal = new Vector3()
const across = new Vector3()

// Sample the surface under each hub, including the extra distance covered
// by the outside wheels. A single plane through the centre of the car
// cannot follow both ends of the car during a bank transition.
function wheelLift(
  circuit: Circuit,
  distance: number,
  offset: number,
  p: RoadSample,
  group: Object3D,
  wheel: Object3D,
  width: number,
) {
  const { x, z } = wheel.position
  contact.set(x, 0, z).applyQuaternion(group.quaternion)
  const along = contact.x * p.tx + contact.z * p.tz
  const lane = offset + contact.z * p.tx - contact.x * p.tz
  const q = circuit.at(distance + along / Math.max(0.45, 1 - lane * p.bend))
  const lateral = (p.z + contact.z - q.z) * q.tx - (p.x + contact.x - q.x) * q.tz
  const height = q.height + lateral * (q.bank ?? 0) - p.height - contact.y
  const lift = height * normal.y
  const edge = Math.abs(lateral) - asphaltEdge
  if (edge < -0.35 || edge > kerbProfile.end + 0.35) return lift

  // The rounded shoulder of the tyre can meet the crest before the wheel
  // centre does. Use the steered axle, which is unaffected by wheel spin.
  across.set(1, 0, 0).applyQuaternion(wheel.quaternion).applyQuaternion(group.quaternion)
  const footprint = width * 0.4 * Math.abs(across.z * q.tx - across.x * q.tz)
  const shift = Math.sign(lateral) * (normal.z * q.tx - normal.x * q.tz)
  const diagonal = Math.abs(across.x * q.tx + across.z * q.tz)
  return (
    lift +
    normal.y * support(edge + shift * lift, footprint, shift * normal.y, wheel.position.y, diagonal)
  )
}

// Rebuild from the absolute pose on every draw. Seeking a replay, showing a
// ghost and returning from a kerb must never accumulate suspension travel.
export function placeCar(
  circuit: Circuit,
  p: RoadSample,
  { group, frame, wheels }: Assembly,
  car: Car,
  pose: Pose = car,
) {
  const heading = Math.atan2(p.tx, -p.tz)
  const distance = pose.distance + (pose.coast ?? 0)
  const body = car.model === 'formula' ? undefined : car.spec
  const ride = suspension(circuit, distance, pose.offset, !!body)
  group.position.set(p.x, ride?.height ?? p.height, p.z)
  group.rotation.set(Math.atan(p.grade), -heading, Math.atan(p.bank ?? 0), 'YXZ')
  group.rotateY(-pose.yaw)
  frame.position.y = frame.rotation.z = frame.rotation.x = 0
  rollWheels(wheels, car, pose.rack, pose.spin ?? distance, pose.rearSpin ?? distance, ride?.travel)
  if (circuit.series !== 'original') return heading

  normal.set(0, 1, 0).applyQuaternion(group.quaternion)
  let front = 0,
    rear = 0,
    roll = 0
  for (const wheel of wheels) {
    const { x, z } = wheel.position
    const lift = wheelLift(circuit, distance, pose.offset, p, group, wheel, tyreWidth(body, z < 0))
    wheel.position.y += lift
    if (z < 0) front += lift * 0.5
    else rear += lift * 0.5
    roll += (lift / x) * 0.25
  }
  // Let the springs absorb part of the step while the chassis follows
  // the plane through the two axle midpoints and the mean crossfall.
  const follow = body ? 0.72 : 0.86
  const pitch = (front - rear) / (car.spec.front + car.spec.rear)
  frame.rotation.x = pitch * follow
  frame.rotation.z = roll * follow
  frame.position.y = (rear + car.spec.rear * pitch) * follow
  return heading
}
