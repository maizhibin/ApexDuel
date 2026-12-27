import * as THREE from 'three'
import type { Look } from '../game/camera.ts'
import { clamp } from '../game/circuit.ts'
import type { Car } from '../game/race.ts'
import { isGT, isPrototype } from '../game/vehicles.ts'
import { directCamera } from './camera-stability.ts'
import { shapes } from './gt-body.ts'
import { prototypes } from './prototype-body.ts'

// Both mounts follow the chassis, not the circuit tangent. When the rear
// breaks loose the driver sees where the car points rather than the next apex.
export function frontCamera(
  camera: THREE.PerspectiveCamera,
  car: Car,
  root: THREE.Group,
  aspect: number,
  motion: number,
  shake: number,
  bumper: boolean,
  look?: Look,
  damping = directCamera,
) {
  const gt = isGT(car.model) ? shapes[car.model].cabin : undefined
  const p1 = isPrototype(car.model) ? prototypes[car.model].windscreen : undefined
  // Mount the lens just above the slope of the actual windscreen on each
  // body. The painted bonnet (or the open-wheel nose) remains in the shot.
  const z = bumper
    ? -car.spec.length / 2 - 0.07
    : gt
      ? gt[0] + 0.45 * (gt[1] - gt[0])
      : (p1?.[1] ?? -0.755)
  const y = bumper ? 0.34 : gt ? gt[4] - 0.105 : (p1?.[0] ?? 0.94)
  const speed = clamp(Math.abs(car.speed) / 82, 0, 1) * motion
  const focal = clamp(aspect * 0.89, Math.min(aspect * 1.38, 0.5), bumper ? 0.81 : 0.9)
  camera.aspect = aspect
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.5 / (focal * (1 - speed * 0.108))))
  camera.updateProjectionMatrix()
  camera.position
    .set(0, y + shake * 0.009 * damping.sway, z)
    .applyQuaternion(root.quaternion)
    .add(root.position)
  const pitch = clamp(car.accel * 0.00071, -0.012, 0.008) * motion
  const roll = clamp(car.lateral * 0.0008, -0.016, 0.016) * motion
  camera.quaternion.copy(root.quaternion)
  camera.rotateY(-damping.yaw - (look?.x ?? 0) * (bumper ? 1.69 : 1.37))
  camera.rotateX((bumper ? -0.044 : -0.113) + pitch * damping.sway - (look?.y ?? 0) * 0.29)
  camera.rotateZ(roll * damping.sway)
}

// A tail-mounted view stays clear of the seat, rear wing and roof for
// all three forward mounts. Render the world at full viewport resolution.
export function rearCamera(
  camera: THREE.PerspectiveCamera,
  car: Car,
  root: THREE.Group,
  aspect: number,
) {
  camera.aspect = aspect
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.5 / clamp(aspect * 0.87, 0.45, 1)))
  camera.updateProjectionMatrix()
  camera.position
    .set(0, car.model === 'formula' ? 0.92 : 1.14, car.spec.length * 0.5 + 0.04)
    .applyQuaternion(root.quaternion)
    .add(root.position)
  camera.quaternion.copy(root.quaternion)
  camera.rotateY(Math.PI)
  camera.rotateX(-0.073)
}
