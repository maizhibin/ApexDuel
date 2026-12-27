import * as THREE from 'three'
import { type Circuit, clamp } from '../game/circuit.ts'
import { axleCrown, axleHeight } from '../game/cross-section.ts'
import { wheelAngle } from '../game/dynamics.ts'
import type { Car } from '../game/race.ts'
import type { Conditions } from '../game/setup.ts'
import type { Vehicle } from '../game/vehicles.ts'

// The open-wheel car has wider tyres. Wheel meshes and the contact patches
// that leave marks on the road must agree even with different track widths.
export function tyreWidth(body: Vehicle | undefined, front: boolean) {
  return body ? (front ? 0.319 : 0.335) : front ? 0.353 : 0.46
}
export function tyreRadius(body: Vehicle | undefined, front: boolean) {
  return body ? 0.341 : front ? 0.356 : 0.382
}
export function halfTrack(body: Vehicle | undefined, front: boolean) {
  return body ? body.width * 0.5 - tyreWidth(body, front) * 0.5 - 0.02 : front ? 0.863 : 0.833
}

// Let the wheels extend beneath the body across a ridge. The Formula
// diffuser runs very close to the ground; closed cars have more clearance.
export function suspension(circuit: Circuit, distance: number, offset: number, closed: boolean) {
  if (circuit.series !== 'ring') return
  const p = circuit.at(distance)
  const axle = axleHeight(p, offset)
  const travel = Math.max(0, axleCrown(p, offset, axle) - (closed ? 0.024 : 0))
  return { height: axle + travel, travel }
}

// The steering axis leans back by five degrees. As the upright turns,
// positive caster leans the loaded outside tyre into the corner. Apply wheel
// spin last, about the steered axle, to keep a spinning rim from wobbling.
const caster = Math.tan((5 * Math.PI) / 180)
export function steerWheel(wheel: THREE.Object3D, spec: Vehicle, rack: number, spin = 0) {
  const angle = wheelAngle(rack, spec, wheel.position.x)
  const camber = Math.atan(caster * Math.sin(angle))
  wheel.rotation.set(-spin, -angle, -camber, 'YZX')
}

// The axle can move vertically without changing the wheel's rolling radius.
export function rollWheels(
  wheels: readonly THREE.Object3D[],
  car: Pick<Car, 'model' | 'spec'>,
  rack: number,
  frontSpin: number,
  rearSpin: number,
  travel = 0,
) {
  const body = car.model === 'formula' ? undefined : car.spec
  for (const [i, wheel] of wheels.entries()) {
    const front = i % 2 === 0
    const radius = tyreRadius(body, front)
    wheel.position.y = radius - travel
    if (front) steerWheel(wheel, car.spec, rack, frontSpin / radius)
    else wheel.rotation.x = -rearSpin / radius
  }
}

// All models use the same immutable 16 KiB mask. Switching a car only
// changes the two materials, never the texture or the wheel batch count.
let mask: THREE.DataTexture | undefined
function frictionBand() {
  const n = 64
  const pixels = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(2 * x + 1 - n, 2 * y + 1 - n) / n
      const pad = clamp((r - 0.41) * 4.5, 0, 1) * clamp((1.08 - r) * 5, 0, 1)
      const glow = pad * (0.93 + 0.07 * Math.sin(93 * r))
      const i = 4 * (y * n + x)
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(255 * glow)
      pixels[i + 3] = 255
    }
  const mask = new THREE.DataTexture(pixels, n, n)
  mask.magFilter = mask.minFilter = THREE.LinearFilter
  mask.needsUpdate = true
  return mask
}

export function brakeDiscs(metal: THREE.MeshStandardMaterial) {
  // Metal on the exhaust, bonnet and fascia must stay cold.
  const front = metal.clone()
  mask ??= frictionBand()
  front.emissiveMap = mask
  front.name = 'front-disc'
  const rear = front.clone()
  rear.name = 'rear-disc'
  return { front, rear }
}

function glow(m: THREE.MeshStandardMaterial, heat: number, exposure: number) {
  const red = clamp((heat - 325) / 415, 0, 1.32)
  const amber = clamp((heat - 520) / 475, 0, 1)
  m.emissive.setRGB(
    red * red * 1.12 * exposure,
    amber * amber * 0.27 * exposure,
    amber ** 4 * 0.034 * exposure,
  )
}

export function updateDiscs(
  discs: ReturnType<typeof brakeDiscs>,
  car: Pick<Car, 'frontHeat' | 'rearHeat'>,
  sky: Pick<Conditions, 'night' | 'dusk'>,
) {
  const exposure = sky.night ? 1.58 : sky.dusk ? 1.12 : 0.77
  glow(discs.front, car.frontHeat, exposure)
  glow(discs.rear, car.rearHeat, exposure)
}
