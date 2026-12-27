import type { Circuit } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { avenueTrees, east, west } from './beishan.ts'
import { type Batch, lit, paintTexture, seeded, solid } from './graphics.ts'
import { place } from './road.ts'

export const seats = [-198, -158, -110, -74, -34, -14, 41, 93, 159, 199, 247, 288]

// Single transparent sheet for cast-iron tree guards, contact shadows and
// drain covers. Keep these out of the static depth capture of the tree crowns.
function ironwork() {
  const map = paintTexture(512, 256, (ctx) => {
    const rand = seeded(430)
    const shadow = (x: number, y: number, r: number, dark: number) => {
      const halo = ctx.createRadialGradient(x, y, r * 0.18, x, y, r)
      halo.addColorStop(0, `rgba(10,12,8,${dark})`)
      halo.addColorStop(0.5, `rgba(20,17,12,${dark * 0.44})`)
      halo.addColorStop(1, 'rgba(42,31,19,0)')
      ctx.fillStyle = halo
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    shadow(128, 128, 127, 0.86)
    ctx.fillStyle = '#454339'
    ctx.fillRect(40, 40, 176, 176)
    ctx.fillStyle = '#817967'
    ctx.fillRect(42, 42, 172, 172)
    for (let i = 0; i < 4800; i++) {
      ctx.fillStyle = rand() < 0.45 ? '#ada085' : '#584f38'
      ctx.fillRect(44 + rand() * 166, 44 + rand() * 166, 1 + rand() * 3, rand() * 3)
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(45, 45, 166, 166)
    ctx.clip()
    ctx.translate(128, 128)
    for (let r = 60; r < 119; r += 6) {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.strokeStyle = '#32362e'
      ctx.lineWidth = 3
      ctx.stroke()
    }
    for (let j = 0; j < 16; j++) {
      ctx.fillStyle = '#938c74'
      ctx.fillRect(-1.75, 59, 3.5, 62)
      ctx.rotate(Math.PI / 8)
    }
    ctx.restore()
    shadow(128, 128, 86, 0.92)
    shadow(320, 64, 63, 0.85)
    ctx.fillStyle = '#49423b'
    ctx.fillRect(263, 134, 242, 115)
    ctx.fillStyle = '#837865'
    ctx.fillRect(268, 138, 232, 106)
    ctx.fillStyle = '#292925'
    for (let k = 279; k < 498; k += 16) {
      ctx.fillRect(k, 146, 9, 42)
      ctx.fillRect(k, 194, 9, 42)
    }
  })
  const m = solid(map, {
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  m.name = 'pavement-detail'
  return m
}

export function walkDetails(c: Circuit, at: (x: number, z: number) => Batch) {
  const iron = ironwork()
  const rand = seeded(1890)
  const net = streetNetwork()
  const leaves = ['#c59d3f', '#af9c49', '#81743f', '#998047', '#b97b3c', '#ada44f', '#83793c']
  for (const { s, offset } of avenueTrees(c)) {
    const p = c.at(s)
    const b = at(p.x, p.z)
    const pt = (x: number, z: number) => place(p, offset + x, 0.133, z)
    b.quad(pt(-1.1, -1.1), pt(1.1, -1.1), pt(1.1, 1.1), pt(-1.1, 1.1), '#ffffff', iron, 0, 0, 0.5, 1)
    const sign = Math.sign(offset)
    // Leaves gather along the gutter and in small drifts near the tree roots.
    for (let k = 0; k < 16; k++) {
      const road = k < 10
      const x = sign * (road ? 7.68 - rand() ** 3 * 1.28 : 8.1 + rand() * 2.85)
      const d = (rand() - 0.5) * (k < 7 ? 2.65 : 7.3)
      const r = 0.04 + 0.065 * rand()
      const a = rand() * 2 * Math.PI,
        u = r * Math.cos(a),
        v = r * Math.sin(a)
      const leaf = (i: number, j: number, h = 0) =>
        place(p, x + u * i - v * j, (road ? 0.01 : 0.144) + h, d + i * v + j * u)
      const tint = lit(leaves[Math.floor(rand() * leaves.length)], 0.66 + 0.67 * rand())
      b.quad(
        leaf(-1, 0),
        leaf(-0.1, -0.65, 0.016),
        leaf(1, 0, 0.006),
        leaf(0.02, 0.02),
        lit(tint, 0.58),
        undefined,
        0,
        0,
        1,
        1,
        tint,
      )
      b.quad(leaf(-1, 0), leaf(0.02, 0.02), leaf(1, 0, 0.006), leaf(-0.2, 0.77, 0.014), tint)
    }
  }
  for (const s of seats) {
    const p = c.at(s)
    const pt = (x: number, z: number) => place(p, x, 0.131, z)
    at(p.x, p.z).quad(
      pt(9.88, -1.55),
      pt(11.43, -1.55),
      pt(11.43, 1.55),
      pt(9.88, 1.55),
      '#ffffff',
      iron,
      0.5,
      0.5,
      0.75,
      1,
    )
  }
  for (const sign of [-1, 1]) {
    for (let s = west + 10; s < east; s += 23) {
      const p = c.at(s, sign * 7.55)
      if (net.nearest(p.x, p.z).edge < 3) continue
      const pt = (x: number, z: number) => place(p, x, 0.009, z)
      at(p.x, p.z).quad(
        pt(-0.205, -0.436),
        pt(-0.205, 0.436),
        pt(0.205, 0.436),
        pt(0.205, -0.436),
        '#ddd9d1',
        iron,
        0.5,
        0,
        1,
        0.5,
      )
    }
  }
}
