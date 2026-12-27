import * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import { signalCycle, signalState, streetSignals } from '../game/city-signals.ts'
import { streetNetwork } from '../game/city-streets.ts'
import type { Race } from '../game/race.ts'
import { batch, paintTexture, type XYZ } from './graphics.ts'
import { place } from './road.ts'
import type { Surfaces } from './surfaces.ts'

const lamps = ['red', 'amber', 'green'] as const
const tints = { red: '#ff282b', amber: '#ffba1f', green: '#10ff98' }
const rows = Math.ceil((signalCycle + 1) / 4)
const width = 3.68,
  height = 0.805

// Each possible phase occupies one tile. Seeking in a replay or changing
// the lights updates only texture coordinates; no text or canvas uploads.
function boards() {
  return paintTexture(1024, rows * 56, (ctx) => {
    const masks = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]
    const segments = [
      [3, 0, 15, 3],
      [18, 3, 3, 14],
      [18, 21, 3, 14],
      [3, 35, 15, 3],
      [0, 21, 3, 14],
      [0, 3, 3, 14],
      [3, 17.5, 15, 3],
    ]
    for (let frame = 0; frame <= signalCycle; frame++) {
      const { lamp, seconds } = signalState({ offset: 0 }, frame ? frame - 1 : undefined)
      ctx.save()
      ctx.translate((frame % 4) * 256, Math.floor(frame / 4) * 56)
      ctx.fillStyle = '#0a1018'
      ctx.fillRect(0, 0, 256, 56)
      ctx.fillStyle = '#465259'
      ctx.fillRect(173, 4, 2, 48)
      for (const [i, color] of lamps.entries()) {
        const lit = lamp === color
        const x = 32 + i * 55
        const lens = ctx.createRadialGradient(x - 4, 23, 1, x, 28, 19)
        lens.addColorStop(0, lit ? '#ffffff' : '#263139')
        lens.addColorStop(0.38, lit ? tints[color] : '#1c2529')
        lens.addColorStop(1, lit ? tints[color] : '#121b23')
        ctx.fillStyle = lens
        ctx.strokeStyle = lit ? '#becbd2' : '#495256'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.arc(x, 28, 18, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
      for (const [i, n] of [Math.floor(seconds / 10), seconds % 10].entries()) {
        const digit = !frame || (i === 0 && n === 0) ? 0 : masks[n]
        for (const [k, [x, y, w, h]] of segments.entries()) {
          ctx.fillStyle = digit & (1 << k) ? tints[lamp] : '#18232b'
          ctx.fillRect(189 + x + 32 * i, 9 + y, w, h)
        }
      }
      ctx.restore()
    }
  })
}

function aura() {
  return paintTexture(64, 64, (ctx) => {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, '#ffffff')
    glow.addColorStop(0.26, '#ffffff88')
    glow.addColorStop(0.53, '#ffffff26')
    glow.addColorStop(1, '#ffffff00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 64, 64)
  })
}

export function citySignals(map: THREE.Group, forward: Circuit, mat: Surfaces) {
  const hardware = batch(mat.base)
  const boardMaterial = new THREE.MeshBasicMaterial({ map: boards() })
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: aura(),
    transparent: true,
    fog: false,
    depthWrite: false,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
  })
  glowMaterial.name = 'city-glow'
  const screens = batch(boardMaterial),
    glows = batch(glowMaterial)
  const net = streetNetwork()
  const body = '#1c2930',
    metal = '#8b9ba1'
  for (const signal of streetSignals)
    for (const side of [1, -1]) {
      // Keep the mast on the far sidewalk, outside the mouths of side roads.
      // The street-name gantries are a separate pair 46 m before each crossing.
      const reach =
        [15, 13, 17, 12, 19, 10, 21, 23, 26, 29].find((d) => {
          const pt = forward.at(signal.s + d * side, 9.08 * side)
          return net.nearest(pt.x, pt.z).edge > 2.2
        }) ?? 15
      const p = forward.at(signal.s + side * reach)
      const mount = (x: number, y: number) => place(p, side * x, y)
      hardware.box(mount(9.08, 0.38), 0.49, 0.69, 0.49, '#717d80')
      hardware.beam(mount(9.08, 0.58), mount(9.08, 6.35), 0.207, metal)
      hardware.beam(mount(9.08, 6.13), mount(1.94, 6.13), 0.177, metal)
      hardware.beam(mount(9.08, 4.87), mount(5.93, 6.11), 0.088, metal)
      const [cx, cy, cz] = mount(4.06, 5.52)
      // Turn the face towards the approach even on the curved Jiefang Rd.
      const look = forward.at(signal.s - side * 17, side * 3.9)
      const angle = Math.atan2(cx - look.x, look.z - cz)
      const co = Math.cos(angle),
        si = Math.sin(angle)
      const pt = (x: number, y: number, z: number): XYZ => [
        cx + co * x - si * z,
        cy + y,
        cz + si * x + co * z,
      ]
      hardware.box([cx, cy, cz], width + 0.13, height + 0.13, 0.23, body, angle)
      // Rear service panels, feed rail and the two brackets visible from
      // the opposite carriageway. The screen itself faces oncoming cars.
      hardware.box(pt(0, 0, -0.13), width - 0.19, 0.073, 0.069, '#475256', angle)
      for (const x of [-1.28, 1.27]) {
        hardware.box(pt(x, 0, -0.153), 0.113, height - 0.052, 0.067, '#4f6068', angle)
        hardware.beam(pt(x, 0.17, -0.166), mount(4.06 + x, 6.11), 0.079, metal)
      }
      hardware.box(pt(0, 0, 0.111), width + 0.071, height + 0.071, 0.04, '#c9d5d4', angle)
      const w = width / 2,
        h = height / 2
      screens.quad(pt(-w, -h, 0.14), pt(w, -h, 0.14), pt(w, h, 0.14), pt(-w, h, 0.14), '#ffffff')
      for (let i = 0; i < 3; i++) {
        const x = width * ((32 + i * 55) / 256 - 0.5)
        // Short curved sun visors shade the lenses without blocking the view
        // from the stop line. The glow quads face approaching traffic only.
        const rim = (a: number, z: number) => pt(x + 0.316 * Math.sin(a), 0.316 * Math.cos(a), z)
        for (let k = -3; k < 3; k++) {
          const a = k * 0.456,
            b = a + 0.456
          hardware.quad(rim(a, 0.138), rim(b, 0.138), rim(b, 0.327), rim(a, 0.327), body)
        }
        const d = 0.884
        glows.quad(
          pt(x - d, -d, 0.331),
          pt(x + d, -d, 0.331),
          pt(x + d, d, 0.331),
          pt(x - d, d, 0.331),
          '#000000',
        )
      }
    }
  hardware.addTo(map)
  const lit = new THREE.Group()
  screens.addTo(lit)
  glows.addTo(lit)
  map.add(lit)
  const uv = (lit.children[0] as THREE.Mesh).geometry.getAttribute('uv')
  const rgb = (lit.children[1] as THREE.Mesh).geometry.getAttribute('color')
  const tint = new THREE.Color()
  let tick = Number.NaN
  return (race: Race) => {
    glowMaterial.opacity = race.sky.night ? 0.93 : race.sky.dusk ? 0.72 : 0.38
    const time = race.tour ? Math.floor(race.elapsed) : -1
    if (time === tick) return
    tick = time
    for (const [i, signal] of streetSignals.entries()) {
      const { lamp, frame } = signalState(signal, race.tour ? race.elapsed : undefined)
      const u = frame % 4,
        v = Math.floor(frame / 4)
      for (let k = i * 8; k < i * 8 + 8; k++) {
        const corner = k % 4
        uv.setXY(
          k,
          (u + (corner === 1 || corner === 2 ? 0.996 : 0.004)) / 4,
          1 - (v + (corner < 2 ? 0.987 : 0.013)) / rows,
        )
      }
      tint.set(tints[lamp])
      for (let k = i * 24; k < i * 24 + 24; k++) {
        const active = lamps[Math.floor(k / 4) % 3] === lamp
        rgb.setXYZ(k, active ? tint.r : 0, active ? tint.g : 0, active ? tint.b : 0)
      }
    }
    uv.needsUpdate = rgb.needsUpdate = true
  }
}
