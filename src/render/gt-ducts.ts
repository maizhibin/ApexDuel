import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import type { XYZ } from './graphics.ts'
import { attach, type Material } from './parts.ts'

type XY = [number, number]
export type Outline = XY[]
type Face = (x: number, y: number, layer?: number) => XYZ

// All dimensions are in the unwrapped XY plane. Only after trimming the
// bumper do we bend the panel and the matching intake lip around the nose.
function cross(a: XY, b: XY, p: XY) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
}

function convexCut(poly: Outline) {
  const bounds = new THREE.Box2().setFromPoints(poly.map(([x, y]) => new THREE.Vector2(x, y)))
  return { poly, bounds }
}

function cuts(outline: Outline) {
  const path = outline.map(([x, y]) => new THREE.Vector2(x, y))
  const n = path.length
  if (THREE.ShapeUtils.isClockWise(path)) {
    path.reverse()
    outline = [...outline].reverse()
  }
  if (outline.every((p, i) => cross(p, outline[(i + 1) % n], outline[(i + 2) % n]) >= -1e-9))
    return [convexCut(outline)]
  return THREE.ShapeUtils.triangulateShape(path, []).map((t) => convexCut(t.map((i) => outline[i])))
}

// Keep the outside of each half-plane and pass only the inside on to the
// next edge. A contour splits just the affected cells, never the whole skin.
function subtract(points: Outline, hole: Outline): Outline[] {
  for (let i = 0; i < hole.length; i++) {
    const a = hole[i],
      b = hole[(i + 1) % hole.length]
    if (points.every((p) => cross(a, b, p) <= 0)) return [points]
  }
  const pieces: Outline[] = []
  let inside = points
  for (let i = 0; i < hole.length && inside.length >= 3; i++) {
    const a = hole[i],
      b = hole[(i + 1) % hole.length]

    const next: Outline = [],
      out: Outline = []
    let start = inside[inside.length - 1]
    let d = cross(a, b, start)
    for (const end of inside) {
      const e = cross(a, b, end)
      const outside = e < 0
      const wasOutside = d < 0
      if (outside !== wasOutside) {
        const t = d / (d - e)
        const p: XY = [mix(start[0], end[0], t), mix(start[1], end[1], t)]
        next.push(p)
        out.push(p)
      }
      if (outside) out.push(end)
      else next.push(end)
      start = end
      d = e
    }
    if (out.length >= 3) pieces.push(out)
    inside = next
  }
  return pieces
}

// Share the edge vertices so curved lenses, decals and the surrounding
// surface interpolate a single normal across their tessellation.
export function projectedSurface(face: Face, rear: boolean, layer = 0) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const vertices = new Map<number, number>()
  function vertex(x: number, y: number) {
    // Quantise in micrometres. The projected coordinates span less than
    // six metres, so one numeric key also covers the longer bonnet panels.
    const key = Math.round(x * 1e6) * 1e7 + Math.round(y * 1e6)
    let id = vertices.get(key)
    if (id !== undefined) return id
    id = positions.length / 3
    vertices.set(key, id)
    positions.push(...face(x, y, layer))
    uv.push(x * 5, y * 5)
    return id
  }
  function triangle(a: number, b: number, c: number) {
    if (a === b || b === c || c === a) return
    if (rear) indices.push(a, b, c)
    else indices.push(a, c, b)
  }
  function geometry() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }
  return { vertex, triangle, geometry }
}

export function ventedPanel(
  point: (u: number, v: number) => XY,
  face: Face,
  rear: boolean,
  openings: Outline[],
) {
  const holes = openings.flatMap(cuts)
  const surface = projectedSurface(face, rear)
  const nx = 64,
    ny = 28
  let row = Array.from({ length: nx + 1 }, (_, i) => point(i / nx, 0))
  for (let j = 1; j <= ny; j++) {
    const next = Array.from({ length: nx + 1 }, (_, i) => point(i / nx, j / ny))
    for (let i = 1; i <= nx; i++) {
      const cell = [row[i - 1], row[i], next[i], next[i - 1]]
      const minX = Math.min(cell[0][0], cell[1][0], cell[2][0], cell[3][0])
      const maxX = Math.max(cell[0][0], cell[1][0], cell[2][0], cell[3][0])
      const minY = Math.min(cell[0][1], cell[1][1], cell[2][1], cell[3][1])
      const maxY = Math.max(cell[0][1], cell[1][1], cell[2][1], cell[3][1])
      let pieces = [cell]
      for (const {
        bounds: { min, max },
        poly,
      } of holes) {
        if (!pieces.length) break
        if (maxX <= min.x || minX >= max.x || maxY <= min.y || minY >= max.y) continue
        pieces = pieces.flatMap((piece) => subtract(piece, poly))
      }
      for (const p of pieces) {
        for (let k = 2; k < p.length; k++) {
          if (cross(p[0], p[k - 1], p[k]) < 1e-10) continue
          surface.triangle(surface.vertex(...p[0]), surface.vertex(...p[k - 1]), surface.vertex(...p[k]))
        }
      }
    }
    row = next
  }
  return surface.geometry()
}

// Sweep the rolled lip and throat as a single surface. Sample long edges in
// small steps so even a wide intake meets the convex bumper without a gap.
export function ductWall(
  g: THREE.Group,
  material: Material,
  face: Face,
  path: Outline,
  depth: number,
  rear: boolean,
) {
  const boundary = path.map(([x, y]) => new THREE.Vector2(x, y))
  if (THREE.ShapeUtils.isClockWise(boundary)) boundary.reverse()
  const center = new THREE.Box2().setFromPoints(boundary).getCenter(new THREE.Vector2())
  const strip = [
    [-0.018, -0.009],
    [-0.014, 0.005],
    [0.014, 0.01],
    [0.047, 0.003],
    [0.12, -depth],
  ]
  const pos: number[] = [],
    indices: number[] = [],
    uv: number[] = []
  for (const [i, a] of boundary.entries()) {
    const b = boundary[(i + 1) % boundary.length]
    const steps = Math.ceil(a.distanceTo(b) / 0.034)
    for (let step = 0; step < steps; step++) {
      const point = a.clone().lerp(b, step / steps)
      for (const [t, z] of strip) {
        pos.push(...face(mix(point.x, center.x, t), mix(point.y, center.y, t), z))
        uv.push(point.x * 5, point.y * 5)
      }
    }
  }
  const n = pos.length / 3
  for (let i = 0; i < n; i += strip.length) {
    for (let j = 0; j < strip.length - 1; j++) {
      const a = i + j,
        b = (a + strip.length) % n
      if (rear) indices.push(a, b, a + 1, b, b + 1, a + 1)
      else indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  attach(g, geo, material, [0, 0, 0])
}
