import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import type { Car } from '../game/race.ts'
import type { Conditions } from '../game/setup.ts'
import type { Vehicle } from '../game/vehicles.ts'

// The open-wheel car has wider tyres. Wheel meshes and the contact patches
// that leave marks on the road must agree even with different track widths.
export function tyreWidth(body: Vehicle | undefined, front: boolean) {
  return body ? (front ? 0.319 : 0.335) : front ? 0.353 : 0.46
}
export function halfTrack(body: Vehicle | undefined, front: boolean) {
  return body ? body.width * 0.5 - tyreWidth(body, front) * 0.5 - 0.02 : front ? 0.863 : 0.833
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
