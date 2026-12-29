import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import type { Race } from '../game/race.ts'
import { seeded } from './graphics.ts'

// Reuse two indexed buffers for all the pieces. Nothing here is simulated
// on the physics clock, or included in mirrors, shadows or road reflections.
function strips(size: number, soft = false) {
  const vertices = new THREE.BufferAttribute(new Float32Array(size * 12), 3)
  const colors = new THREE.BufferAttribute(new Float32Array(size * 16), 4)
  const indices = new Uint16Array(size * 6)
  const uv = new Float32Array(size * 8)
  for (let i = 0; i < size; i++) {
    const n = 4 * i
    indices.set([n, n + 1, n + 2, n + 2, n + 1, n + 3], 6 * i)
    uv.set([0, 0, 1, 0, 0, 1, 1, 1], 8 * i)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', vertices.setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('color', colors.setUsage(THREE.DynamicDrawUsage))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  const material = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    depthWrite: false,
    transparent: true,
    fog: false,
    toneMapped: false,
  })
  material.forceSinglePass = true
  if (soft) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, '#fff')
    glow.addColorStop(0.15, '#ffffffaf')
    glow.addColorStop(0.4, '#ffffff38')
    glow.addColorStop(1, '#ffffff00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 64, 64)
    material.map = new THREE.CanvasTexture(canvas)
    material.blending = THREE.AdditiveBlending
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = soft ? 9 : 8
  let count = 0
  function point(x: number, y: number, z: number, color: THREE.Color, alpha: number) {
    vertices.setXYZ(count, x, y, z)
    colors.setXYZW(count++, color.r, color.g, color.b, alpha)
  }
  // Two half-axes in world space, with separate tail and head opacity.
  function quad(
    x: number,
    y: number,
    z: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    color: THREE.Color,
    head = 1,
    tail = head,
  ) {
    point(x - ax - bx, y - ay - by, z - az - bz, color, tail)
    point(x - ax + bx, y - ay + by, z - az + bz, color, tail)
    point(x + ax - bx, y + ay - by, z + az - bz, color, head)
    point(x + ax + bx, y + ay + by, z + az + bz, color, head)
  }
  function upload() {
    geometry.setDrawRange(0, count * 1.5)
    for (const attr of [vertices, colors]) {
      attr.clearUpdateRanges()
      if (count) attr.addUpdateRange(0, count * attr.itemSize)
      attr.needsUpdate = true
    }
    count = 0
  }
  return { mesh, point, quad, upload }
}

const palette = ['#ffcf32', '#ff6a23', '#fff2a8', '#fffefa', '#ff3459', '#28e2fa', '#ff8fbd'].map(
  (c) => new THREE.Color(c),
)
const white = palette[3]
const gold = palette[0]
const ink = new THREE.Color('#072f40')
const wing = new THREE.Color('#c6f8ff')
const tau = 2 * Math.PI

export function celebration(scene: THREE.Scene, compact: boolean) {
  const group = new THREE.Group()
  group.visible = false
  scene.add(group)
  // At most 510 petals, 16 × 16 ribbon quads, 3 × 88 pairs of sparks and two dragonflies.
  const paper = strips(compact ? 800 : 1600)
  const glow = strips(compact ? 180 : 310, true)
  group.add(paper.mesh, glow.mesh)
  const random = seeded(4310)
  const confetti = Array.from({ length: compact ? 210 : 510 }, (_, i) => ({
    x: (random() - 0.5) * 17,
    y: random() * 9.5,
    z: random() * 14 - 8,
    phase: random() * tau,
    speed: 1.5 + random() * 2.3,
    size: 0.025 + random() * 0.046,
    color: palette[i % palette.length],
  }))

  function streamers(t: number, wind: number) {
    for (const p of confetti) {
      const a = p.phase + t * p.speed
      const y = p.y + (2 - t) * p.speed + 0.16 * Math.cos(a * 3)
      if (y < 0.07 || y > 7.8) continue
      const x = p.x + 0.66 * Math.cos(a) + wind
      const z = p.z + 0.4 * Math.sin(a)
      if (Math.abs(x) < 2.3 && z > -1 && y < 1.5) continue
      const dx = Math.cos(a * 3) * p.size
      const dy = Math.sin(a * 3) * p.size
      paper.quad(x, y, z, dx, dy, 0, -dy * 0.42, dx * 0.42, 0.046 * Math.sin(a * 4), p.color, 0.9)
    }
    for (let i = 0; i < (compact ? 9 : 16); i++) {
      const side = i % 2 ? 1 : -1
      const base = side * (2.3 + ((i * 1.35) % 4)) + wind
      const top = 1.05 + ((i * 2.43) % 5.4) + (2 - t) * 2
      let px = 0,
        py = 0,
        pz = 0,
        w = 0
      const color = palette[i % 6]
      for (let k = 0; k <= 16; k++) {
        const a = k * 0.58 + i * 3 + t * 4
        const x = base + 0.19 * Math.cos(a) + k * 0.032 * side
        const y = top - 0.102 * k + 0.07 * Math.sin(a)
        const z = -3.9 + ((i * 2.13) % 8) + 0.2 * Math.sin(a)
        const width = Math.cos(a - 0.4) * 0.037
        if (k && y > 0.06) {
          paper.point(px - w, py, pz, color, 0.98)
          paper.point(px + w, py, pz, color, 0.75)
          paper.point(x - width, y, z, color, 0.98)
          paper.point(x + width, y, z, color, 0.75)
        }
        px = x
        py = y
        pz = z
        w = width
      }
    }
  }

  function shell(x: number, y: number, z: number, t: number, color: THREE.Color, power: number) {
    if (t < -0.48 || t >= 1.32) return
    if (t < 0) {
      const h = y + t * 17
      paper.quad(x, h - 1.4, z, 0, 1.4, 0, 0.036, 0, 0, gold, 1, 0)
      glow.quad(x, h, z, 0.47, 0, 0, 0, 0.68, 0, color)
      return
    }
    const fade = clamp((1.32 - t) * 1.45, 0, 1)
    const radius = 1.86 * (1 - Math.exp(-1.85 * t)) * power
    const n = compact ? 44 : 88
    glow.quad(x, y, z, 2.7, 0, 0, 0, 2.7, 0, color, Math.exp(-4 * t))
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996
      const depth = (2 * (i + 0.5)) / n - 1
      const q = Math.sqrt(1 - depth * depth)
      const reach = radius * (i % 4 === 0 ? 0.58 : 1)
      const dx = Math.cos(a) * q
      const dy = Math.sin(a) * q
      const px = x + reach * dx
      const py = y + reach * dy - t * t * 2.3
      const pz = z + reach * depth
      const trail = reach * (0.31 - t * 0.16)
      const lit = fade * (0.85 + 0.15 * Math.cos(i * 31 + t * 36))
      const hue = i % 4 === 0 ? white : color
      paper.quad(
        px - dx * trail,
        py - dy * trail + t * t * 0.38,
        pz,
        dx * trail,
        dy * trail - t * t * 0.38,
        0,
        -0.035 * dy,
        0.035 * dx,
        0,
        hue,
        lit,
        0,
      )
      glow.quad(px, py, pz, 0.25, 0, 0, 0, 0.25, 0, hue, lit)
      paper.quad(px, py, pz, 0.035, 0, 0, 0, 0.035, 0, white, lit)
    }
  }

  function dragonfly(t: number, side: number, y: number, z: number) {
    const x = side * (2.15 + 0.45 * Math.cos(t * 3 + side))
    const h = y + 0.21 * Math.sin(t * 4)
    const sway = Math.cos(t * 49)
    paper.quad(x, h, z, 0.12, 0.024, 0.037, 0, 0.014, 0, ink)
    paper.quad(x, h + 0.006, z, 0.12, 0.024, 0.037, 0, 0.006, 0, palette[5])
    paper.quad(x + 0.115, h + 0.022, z + 0.032, 0.025, 0, 0, 0, 0.024, 0, ink)
    for (const front of [-1, 1])
      for (const flank of [-1, 1]) {
        const lift = 0.06 * sway + flank * 0.05
        const u = 0.042 * front
        paper.quad(
          x + 0.061 + u,
          h + 0.014 + lift,
          z + flank * 0.07,
          u,
          lift,
          flank * 0.07,
          0.018,
          0,
          0,
          wing,
          0.33,
          0.86,
        )
      }
  }

  function show(camera: THREE.PerspectiveCamera, race: Race, lane: number, time: number) {
    const end = race.laps * race.circuit.length
    const p = race.circuit.at(end, lane)
    group.position.set(p.x, p.height, p.z)
    const yaw = Math.atan2(p.tx, p.tz) - (lane >= 0 ? 0.8 : -0.8)
    group.rotation.y = yaw
    // Keep the flutter slow around the apex of the camera move.
    const t = 2 + (time - 2) * 0.6
    streamers(t, (t - 2) * 0.8)
    shell(-4.2, 5.2, -8, time - 1.48, gold, 2.38)
    shell(4.4, 5.6, -10.5, time - 1.65, palette[5], 2.45)
    shell(0.4, 6.8, -12, time - 1.83, palette[4], 2.1)
    if (race.sky.rain < 0.4 && !race.sky.snow) {
      dragonfly(t, 1, 2.02, 1.5)
      dragonfly(t + 0.7, -1, 1.62, 1.1)
    }
    paper.upload()
    glow.upload()
    group.visible = camera.position.distanceToSquared(group.position) < 170 * 170
  }
  return {
    warm() {
      // Populate a tiny hidden grid pass so both material variants are
      // linked before a finisher shares the frame with a live driver.
      group.visible = true
    },
    show,
    hide() {
      group.visible = false
    },
  }
}
