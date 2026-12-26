import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import type { Model } from '../game/vehicles.ts'
import type { Shell } from './gt-body.ts'

// Studio strip lights have more energy than an 8-bit panorama can hold. Using
// linear half floats gives the clear lacquer and bare metal distinct highlights.
export function studioLights() {
  const w = 768,
    h = 384
  const data = new Uint16Array(w * h * 4)
  const strips = [
    [0.13, 0.236, 0.08, 0.12, 3.4],
    [0.268, 0.313, 0.018, 0.223, 6.5],
    [0.301, 0.313, 0.009, 0.223, 4.4],
    [0.45, 0.204, 0.159, 0.032, 6],
    [0.45, 0.259, 0.14, 0.019, 4.4],
    [0.628, 0.335, 0.066, 0.1, 2.6],
    [0.772, 0.223, 0.028, 0.338, 6.7],
    [0.832, 0.209, 0.01, 0.32, 4.3],
    [0.955, 0.338, 0.115, 0.025, 5],
    [0.46, 0.478, 0.386, 0.006, 1.8],
    [0.947, 0.467, 0.294, 0.012, 1.9],
  ]
  for (let y = 0; y < h; y++) {
    const v = y / h
    for (let x = 0; x < w; x++) {
      const u = x / w
      let light = v < 0.5 ? 0.058 + 0.15 * (1 - v * 2) ** 0.8 : 0.033 + 0.126 * (v - 0.5)
      for (const [a, b, width, height, power] of strips) {
        const du = Math.min(Math.abs(u - a), 1 - Math.abs(u - a))
        const d = Math.max(0, du - width / 2) + Math.max(0, Math.abs(v - b) - height / 2)
        if (d < 0.033) light += power * (0.91 * clamp(1 - d * 310, 0, 1) + 0.09 * (1 - d / 0.033) ** 2)
      }
      const p = 4 * (x + (h - y - 1) * w)
      data[p] = THREE.DataUtils.toHalfFloat(light * 0.97)
      data[p + 1] = THREE.DataUtils.toHalfFloat(light)
      data[p + 2] = THREE.DataUtils.toHalfFloat(light * 1.09)
      data[p + 3] = 0x3c00
    }
  }
  const env = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
  env.mapping = THREE.EquirectangularReflectionMapping
  env.magFilter = env.minFilter = THREE.LinearFilter
  env.needsUpdate = true
  return env
}

// Bake the soft occlusion in the wheel wells, sill, lower bumper and behind
// the wing into the static mesh once. Directional lighting stays dynamic.
export function finishBody(frame: THREE.Group, model: Model, base?: Shell) {
  const rounded = base && model !== 'formula'
  for (const obj of frame.children) {
    if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) continue
    const attr = obj.geometry.getAttribute('position')
    const normals = obj.geometry.getAttribute('normal')
    const colors = new Uint8Array(attr.count * 3)
    for (let i = 0; i < attr.count; i++) {
      const x = Math.abs(attr.getX(i)),
        y = attr.getY(i),
        z = attr.getZ(i)
      let ao =
        (0.4 + 0.6 * clamp((y - 0.052) / 0.54, 0, 1) ** 0.56) *
        (0.64 + 0.36 * clamp(normals.getY(i) + 1, 0, 1))
      if (rounded) {
        const tail = base.z1 - z
        if (y > 0.6 && y < 0.99 && x < 0.91 && tail < 0.76) {
          ao *= 1 - 0.38 * Math.exp(-((tail - 0.237) ** 2 / 0.083)) * (1 - (x / 0.93) ** 6)
        }
        if (y > 0.78 && y < 1.21 && x < 0.79 && z > -0.87 && z < 1.76) ao *= 0.83
        if (y < 0.22) ao *= 0.69
      }
      const k = i * 3
      colors[k] = Math.round(ao * 255)
      colors[k + 1] = Math.round(ao * 255)
      colors[k + 2] = Math.round((0.039 + 0.961 * ao) * 255)
    }
    obj.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
    // Enable vertex colours only on the body while sharing the live paint
    // tint (and texture) with the other parts of this same car.
    const tint = obj.material.color
    obj.material = obj.material.clone()
    obj.material.color = tint
    obj.material.vertexColors = true
  }
}

export function castCarShadows(root: THREE.Group) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.receiveShadow = true
      obj.castShadow = !obj.material.transparent
    }
  })
}
