import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import { type Model, vehicles } from '../game/vehicles.ts'
import type { Shell } from './gt-body.ts'

// Studio strip lights have more energy than an 8-bit panorama can hold. Using
// linear half floats gives the clear lacquer and bare metal distinct highlights.
export function studioLights() {
  const w = 1024,
    h = 512
  const data = new Uint16Array(w * h * 4)
  // Project the rays onto a virtual studio. The straight edges of the
  // softboxes bend with the panels, just like a strip reflected in a car.
  // Absorb most of the lower hemisphere to keep the sills and rubber dark.
  for (let x = 0; x < w; x++) {
    const yaw = ((x + 0.5) / w - 0.5) * Math.PI * 2
    const dx = Math.cos(yaw),
      dz = Math.sin(yaw)
    const distance = Math.min(5 / Math.abs(dx), 7 / Math.abs(dz))
    const side = Math.abs(dx) * distance > 4.999
    const along = side ? dz * distance : dx * distance
    for (let y = 0; y < h; y++) {
      const slope = Math.tan((0.5 - (y + 0.5) / h) * Math.PI)
      const height = distance * slope
      let light = 0.029
      let cool = 0
      if (height > 4) {
        const a = Math.abs((4 * dx) / slope)
        const b = (4 * dz) / slope
        light = 0.17 + 0.18 * (1 - a / 5)
        if (Math.abs(b) < 5.65) {
          if (a > 1.15 && a < 2.64) light = (dx > 0 ? 5.4 : 7.1) * (1 - (a - 1.15) * 0.51)
          if (Math.abs(a - 2.86) < 0.053 || Math.abs(a - 4.23) < 0.144) light = 5.8
          if (Math.abs(b + 4.43) < 0.18 && a < 0.94) light = 3.5
        }
      } else if (height > 0) {
        const span = Math.abs(along)
        light += 0.21 * (height / 4) ** 2
        if (side && span < 5.82) {
          // Glazed side bays with a reveal between the panes.
          if (height > 1.12 && height < 3.48 && span % 1.94 > 0.091) {
            light = (dx > 0 ? 2.1 : 1.5) * (height / 3.48) ** 1.5
            cool = 1
          }
          if (Math.abs(height - 0.61) < 0.052) light = 2.4
        } else if (!side && span < 4.3) {
          if (span > 2.72 && span < 3.49 && height > 0.45 && height < 3.9) light = dz > 0 ? 3.2 : 4.7
          if (span < 2.56 && Math.abs(height - 3.12) < 0.2) light = 2.65
        }
      } else if (height < -0.58) {
        light += 0.18 * Math.min(1, -1.34 / height)
        cool = 0.4
      }
      const p = 4 * (x + (h - y - 1) * w)
      data[p] = THREE.DataUtils.toHalfFloat(light * (1 - 0.21 * cool))
      data[p + 1] = THREE.DataUtils.toHalfFloat(light * (0.985 - 0.05 * cool))
      data[p + 2] = THREE.DataUtils.toHalfFloat(light * (0.99 + 0.2 * cool))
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
  const spec = vehicles[model]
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
        const smooth = THREE.MathUtils.smoothstep
        // A continuous falloff avoids bands as the sill, arch and glass
        // patches meet. Use the individual car's axle locations.
        const wing = (1 - smooth(x, 0.62, 0.97)) * (1 - smooth(y, 0.88, 1.14))
        ao *= 1 - 0.34 * wing * Math.exp(-((tail - 0.237) ** 2 / 0.085))
        const cabin = smooth(z, -1.15, -0.65) * (1 - smooth(z, 1.16, 1.91))
        ao *= 1 - 0.24 * cabin * (1 - smooth(x, 0.58, 0.92)) * (1 - smooth(y, 0.82, 1.17))
        const axle = Math.min(Math.abs(z + spec.front), Math.abs(z - spec.rear))
        const well = 1 - smooth((y - 0.341) ** 2 + axle ** 2, 0.121, 0.185)
        ao *= 1 - 0.57 * well * smooth(x, 0.56, 0.84)
        ao *= 0.57 + 0.43 * smooth(y, 0.09, 0.39)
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
