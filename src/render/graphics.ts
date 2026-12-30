import * as THREE from 'three'

export type XYZ = [number, number, number]
export type Paint = string | THREE.Color
type Bucket = { positions: number[]; colors: number[]; indices: number[]; uv: number[] }

export function seeded(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function paintTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器无法创建绘图画布')
  draw(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

export function tile(texture: THREE.Texture) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

let twill: THREE.Texture | undefined
export function weave() {
  if (twill) return twill.clone()
  const map = tile(
    paintTexture(256, 256, (ctx) => {
      // Staggered twill, with alternating warp and weft highlights.
      const rand = seeded(9)
      const pixels = ctx.createImageData(256, 256)
      for (let x = 0; x < 256; x++)
        for (let y = 0; y < 256; y++) {
          const i = (x + 256 * y) * 4
          const a = x + y,
            b = x - y + 256
          const warp = (Math.floor(a / 8) + Math.floor(b / 8)) % 4 < 2
          const t = (warp ? a : b) % 8
          const light =
            19 + (warp ? 13 : 4) + Math.sin((Math.PI * t) / 8) * 12 + rand() * 7 + (t % 2) * 3
          pixels.data[i] = light
          pixels.data[i + 1] = light + 2
          pixels.data[i + 2] = light + 6
          pixels.data[i + 3] = 255
        }
      ctx.putImageData(pixels, 0, 0)
    }),
  )
  map.repeat.set(3, 2)
  twill = map
  return map.clone()
}

export function solid(map?: THREE.Texture, options: THREE.MeshBasicMaterialParameters = {}) {
  return new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    map: map ?? null,
    ...options,
  })
}

const palette = new Map<string, THREE.Color>()
function rgb(color: Paint) {
  if (typeof color !== 'string') return color
  let v = palette.get(color)
  if (!v) {
    v = new THREE.Color(color)
    palette.set(color, v)
  }
  return v
}

export const lit = (color: Paint, amount: number) => rgb(color).clone().multiplyScalar(amount)

// The scenery doesn't move. Bake sunlight into the vertex colours and issue one
// draw call per material in each part of the circuit, including all of its rails.
export function batch(base: THREE.Material) {
  const buffers = new Map<THREE.Material, Bucket>()

  function quad(
    a: XYZ,
    b: XYZ,
    c: XYZ,
    d: XYZ,
    color: Paint,
    material = base,
    u0 = 0,
    v0 = 0,
    u1 = 1,
    v1 = 1,
    topColor: Paint = color,
    u2 = u1,
    u3 = u0,
  ) {
    let data = buffers.get(material)
    if (!data) {
      data = { positions: [], indices: [], colors: [], uv: [] }
      buffers.set(material, data)
    }
    const i = data.positions.length / 3
    data.positions.push(...a, ...b, ...c, ...d)
    const low = rgb(color)
    const high = rgb(topColor)
    data.colors.push(
      low.r,
      low.g,
      low.b,
      low.r,
      low.g,
      low.b,
      high.r,
      high.g,
      high.b,
      high.r,
      high.g,
      high.b,
    )
    data.uv.push(u0, v0, u1, v0, u2, v1, u3, v1)
    data.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  function box(p: XYZ, w: number, h: number, depth: number, color: Paint, angle = 0) {
    const co = Math.cos(angle)
    const si = Math.sin(angle)
    const pt = (x: number, y: number, z: number): XYZ => [
      p[0] + (w * x * co - depth * z * si) / 2,
      p[1] + (y * h) / 2,
      p[2] + (depth * z * co + w * x * si) / 2,
    ]
    const a = pt(-1, -1, 1),
      b = pt(1, -1, 1),
      c = pt(1, -1, -1),
      d = pt(-1, -1, -1)
    const e = pt(-1, 1, 1),
      f = pt(1, 1, 1),
      g = pt(1, 1, -1),
      k = pt(-1, 1, -1)
    const front = 0.35 * co + 0.48 * si
    const left = 0.48 * co - 0.35 * si
    quad(a, b, f, e, lit(color, 0.56 + Math.max(0, front)))
    quad(b, c, g, f, lit(color, 0.56 + Math.max(0, -left)))
    quad(c, d, k, g, lit(color, 0.56 + Math.max(0, -front)))
    quad(d, a, e, k, lit(color, 0.56 + Math.max(0, left)))
    quad(e, f, g, k, lit(color, 1.18))
    quad(a, d, c, b, lit(color, 0.36))
  }

  function beam(a: XYZ, b: XYZ, size: number, color: Paint) {
    const axis = new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a)).normalize()
    const side = new THREE.Vector3()
      .crossVectors(
        axis,
        Math.abs(axis.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
      )
      .normalize()
      .multiplyScalar(size / 2)
    const up = new THREE.Vector3().crossVectors(axis, side)
    const p = (origin: XYZ, i: number): XYZ => {
      const u = i % 3 === 0 ? -1 : 1
      const v = i > 1 ? 1 : -1
      return [
        origin[0] + side.x * u + up.x * v,
        origin[1] + side.y * u + up.y * v,
        origin[2] + side.z * u + up.z * v,
      ]
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad(p(a, i), p(b, i), p(b, j), p(a, j), lit(color, [1, 0.68, 0.48, 0.82][i]))
    }
  }

  function addTo(parent: THREE.Object3D) {
    for (const [mat, data] of buffers) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2))
      geometry.setIndex(data.indices)
      parent.add(new THREE.Mesh(geometry, mat))
    }
    buffers.clear()
  }

  return { quad, box, beam, addTo }
}
export type Batch = ReturnType<typeof batch>

export function disposeGroup(root: THREE.Object3D, retained?: ReadonlySet<THREE.Texture>) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const maps = new Set<THREE.Texture>()
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Sprite || node instanceof THREE.Points))
      return
    if (node instanceof THREE.InstancedMesh) node.dispose()
    if (!(node instanceof THREE.Sprite)) geometries.add(node.geometry)
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(mat)
      if (mat.map && !mat.map.isRenderTargetTexture) maps.add(mat.map)
    }
  })
  for (const g of geometries) g.dispose()
  for (const m of materials) m.dispose()
  for (const t of maps) if (!retained?.has(t)) t.dispose()
  root.removeFromParent()
}
