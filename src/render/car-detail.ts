import * as THREE from 'three'
import type { Visual } from './cars.ts'

// Compact only opaque geometry. Retain the original UVs, normals, paint,
// ambient occlusion, race numbers, glass and lights of the selected car.
// A compact paint index references the original vertex buffers. Untextured
// trim can instead bake its colour into a single batch when small on screen.
export function compactIndex(geometry: THREE.BufferGeometry, cell: number) {
  const index = geometry.getIndex()
  const position = geometry.getAttribute('position')
  if (!index || index.count < 1500 || !position) return
  const normal = geometry.getAttribute('normal')
  const representatives = new Map<number, number>()
  const remap = new Int32Array(position.count)
  const error = new Float32Array(position.count)
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / cell
    const v = position.getY(i) / cell
    const w = position.getZ(i) / cell
    const x = Math.round(u)
    const y = Math.round(v)
    const z = Math.round(w)
    const key = (x * 512 + y) * 512 + z
    // Choose the nearest sample to the cell centre. On a thin wing both
    // skins can share a cell. Prefer the exposed face over the underside
    // or the inside of an endplate, keeping the correct normals and UVs.
    const inner = normal && (normal.getY(i) < -0.6 || normal.getX(i) * position.getX(i) < -0.6)
    error[i] = (u - x) ** 2 + (v - y) ** 2 + (w - z) ** 2 + (inner ? 1 : 0)
    remap[i] = key
    const best = representatives.get(key)
    if (best === undefined || error[i] < error[best]) representatives.set(key, i)
  }
  for (let i = 0; i < remap.length; i++) remap[i] = representatives.get(remap[i]) ?? i
  const reduced = position.count > 65534 ? new Uint32Array(index.count) : new Uint16Array(index.count)
  let k = 0
  for (let j = 0; j < index.count; j += 3) {
    const a = remap[index.getX(j)],
      b = remap[index.getX(j + 1)],
      c = remap[index.getX(j + 2)]
    if (a === b || b === c || c === a) continue
    reduced[k++] = a
    reduced[k++] = b
    reduced[k++] = c
  }
  if (k < 9 || k > index.count * 0.82) return
  return new THREE.BufferAttribute(reduced.slice(0, k), 1)
}

function sharingVertices(geometry: THREE.BufferGeometry, index: THREE.BufferAttribute) {
  const low = new THREE.BufferGeometry()
  for (const [name, data] of Object.entries(geometry.attributes)) low.setAttribute(name, data)
  low.setIndex(index)
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  low.boundingSphere = geometry.boundingSphere?.clone() ?? null
  // The full mesh owns the buffers. No compact version is retained across
  // a model swap. Both are released together by the existing car cleanup.
  geometry.addEventListener('dispose', () => low.dispose())
  return low
}

// A single draw for the distant tyre, rim and hub. The wheel still turns
// around the exact steering axis; use the actual tyre dimensions, including
// the different front and rear Formula sizes.
export function distanceWheel(radius: number, halfWidth: number, side: number) {
  const rim = [
    [0, 1.12, 0x333841],
    [0.115, 1.12, 0xc99020],
    [0.17, 1, 0x565e6b],
    [0.5, 0.92, 0x2d313a],
    [0.57, 0.965, 0x515863],
    [0.625, 1.03, 0x151920],
    [0.7, 1, 0x1c1e22],
    [0.927, 0.97, 0x1b1c20],
    [1, 0.79, 0x111317],
    [1, -0.79, 0x111317],
    [0.94, -1, 0x191a1f],
    [0, -1, 0x13151a],
  ]
  const slices = 24
  const profile = rim.map(([r, w]) => new THREE.Vector2(r * radius, -w * halfWidth))
  const geo = new THREE.LatheGeometry(profile, slices).rotateZ((side * Math.PI) / 2)
  const paint = rim.map(([, , tint]) => new THREE.Color(tint))
  const values = new Float32Array(geo.getAttribute('position').count * 3)
  for (let x = 0; x <= slices; x++) {
    for (let j = 0; j < rim.length; j++) {
      const color = paint[j]
      const light = (j === 2 || j === 3) && x % 2 ? 0.28 : 1
      const i = (x * rim.length + j) * 3
      values[i] = color.r * light
      values[i + 1] = color.g * light
      values[i + 2] = color.b * light
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(values, 3))
  return geo
}

// The rigid trim is already in the frame's coordinates after combine().
// Bake only untextured metal, carbon and rubber into a single draw. Paint,
// glass, alpha maps, dynamic lamps and decals stay on the real materials.
type TrimPart = {
  geometry: THREE.BufferGeometry
  color: THREE.Color
  index: THREE.BufferAttribute | null
}
function packTrim(parts: TrimPart[]) {
  const vertices = parts.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0)
  const indices = parts.reduce(
    (n, p) => n + (p.index?.count ?? p.geometry.getAttribute('position').count),
    0,
  )
  const positions = new Float32Array(vertices * 3)
  const normals = new Int8Array(vertices * 3)
  const colors = new Uint8Array(vertices * 3)
  const faces = vertices > 65534 ? new Uint32Array(indices) : new Uint16Array(indices)
  let start = 0,
    head = 0
  for (const { geometry: g, color, index } of parts) {
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal'),
      ao = g.getAttribute('color')
    for (let i = 0; i < (index?.count ?? pos.count); i++)
      faces[head++] = start + (index ? index.getX(i) : i)
    for (let i = 0; i < pos.count; i++) {
      const k = (start + i) * 3
      positions[k] = pos.getX(i)
      positions[k + 1] = pos.getY(i)
      positions[k + 2] = pos.getZ(i)
      normals[k] = Math.round(normal.getX(i) * 127)
      normals[k + 1] = Math.round(normal.getY(i) * 127)
      normals[k + 2] = Math.round(normal.getZ(i) * 127)
      colors[k] = Math.round(color.r * (ao?.getX(i) ?? 1) * 255)
      colors[k + 1] = Math.round(color.g * (ao?.getY(i) ?? 1) * 255)
      colors[k + 2] = Math.round(color.b * (ao?.getZ(i) ?? 1) * 255)
    }
    start += pos.count
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
  geometry.setIndex(new THREE.BufferAttribute(faces, 1))
  return geometry
}

// Use the distance from the camera, not from the driver's car. A 2 m wide
// car spans about 54 pixels here. Allow a small overlap between LODs so
// nearby competitors do not flicker when the gap oscillates in a draft.
export function farCar(squaredDistance: number, focalLength: number, wasFar: boolean) {
  const range = Math.max(24, Math.min(50, focalLength / 54))
  return squaredDistance > (range * (wasFar ? 0.9 : 1.04)) ** 2
}

// The directional light also sees this layer. Main, mirror and garage
// cameras stay on layer zero, preserving the full near-car paint and rims.
export const casterLayer = 1
export function raceDetail(model: Pick<Visual, 'frame' | 'wheels'>) {
  const full: THREE.Object3D[] = []
  const low: THREE.Mesh[] = []
  const trim: TrimPart[] = []
  const reduced: { mesh: THREE.Mesh; original: THREE.BufferGeometry; compact: THREE.BufferGeometry }[] =
    []
  for (const child of model.frame.children) {
    if (
      !(child instanceof THREE.Mesh) ||
      !(child.material instanceof THREE.MeshStandardMaterial) ||
      child.material.transparent
    )
      continue
    const compact = compactIndex(
      child.geometry,
      child.material instanceof THREE.MeshPhysicalMaterial ? 0.054 : 0.045,
    )
    const m = child.material
    if (
      !(m instanceof THREE.MeshPhysicalMaterial) &&
      !m.map &&
      !m.normalMap &&
      child.geometry.getAttribute('normal') &&
      child.position.lengthSq() === 0 &&
      child.quaternion.w === 1 &&
      child.scale.x === 1 &&
      child.scale.y === 1 &&
      child.scale.z === 1 &&
      m.metalness < 0.85 &&
      m.emissive.getHex() === 0 &&
      m.side === THREE.FrontSide &&
      child.visible
    ) {
      trim.push({ geometry: child.geometry, index: compact ?? child.geometry.index, color: m.color })
      full.push(child)
    } else if (compact)
      reduced.push({
        mesh: child,
        original: child.geometry,
        compact: sharingVertices(child.geometry, compact),
      })
  }
  const rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.22 })
  if (trim.length) {
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.42,
      envMapIntensity: 0.5,
    })
    const mesh = new THREE.Mesh(packTrim(trim), material)
    mesh.visible = false
    mesh.castShadow = mesh.receiveShadow = true
    low.push(mesh)
    model.frame.add(mesh)
  }
  for (const wheel of model.wheels) {
    // Brake discs also carry opaque maps. Derive the silhouette from the
    // tread, regardless of the order in which the wheel batches were merged.
    const tyre = wheel.children.find(
      (child) => child instanceof THREE.Mesh && child.material.name === 'tyre',
    )
    if (!(tyre instanceof THREE.Mesh)) continue
    tyre.geometry.computeBoundingBox()
    const bounds = tyre.geometry.boundingBox
    const width = Math.abs(bounds.max.x - bounds.min.x) / 2
    const mesh = new THREE.Mesh(distanceWheel(bounds.max.y, width, Math.sign(wheel.position.x)), rubber)
    mesh.visible = false
    mesh.castShadow = mesh.receiveShadow = true
    full.push(...wheel.children.filter((part) => part.visible))
    low.push(mesh)
    wheel.add(mesh)
  }
  const casters = full.filter((part) => part.castShadow)
  const silhouettes: THREE.Mesh[] = []
  let active = false
  let shadow = false
  return function show(compact: boolean, lightweightShadow = false) {
    const proxy = lightweightShadow && !compact
    if (active === compact && shadow === proxy) return
    active = compact
    if (proxy && !silhouettes.length) {
      // Reuse the already reduced indices for the depth pass. Attaching the
      // proxy to its source also follows its paint-panel transform exactly.
      for (const part of reduced)
        if (part.mesh.castShadow) {
          const caster = new THREE.Mesh(part.compact, part.mesh.material)
          caster.castShadow = true
          caster.layers.set(casterLayer)
          part.mesh.add(caster)
          casters.push(part.mesh)
          silhouettes.push(caster)
        }
    }
    if (shadow !== proxy) {
      for (const part of casters) part.castShadow = !proxy
      for (const caster of silhouettes) caster.visible = proxy
      for (const mesh of low) mesh.layers.set(proxy ? casterLayer : 0)
    }
    shadow = proxy
    for (const part of reduced) part.mesh.geometry = compact ? part.compact : part.original
    for (const mesh of full) mesh.visible = !compact
    for (const mesh of low) mesh.visible = compact || proxy
  }
}
