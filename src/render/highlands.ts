import * as THREE from 'three'
import { type Batch, batch, lit, paintTexture, seeded, solid, tile, type XYZ } from './graphics.ts'
import type { OpenSite } from './original-scenery.ts'

type Random = () => number
type Ground = (x: number, z: number) => number

// A seamless multiscale grain. Carve worn seams across the sandstone and
// apply stronger vertical streaks to the granite above the lake.
function rockSurface(sandstone: boolean) {
  const rand = seeded(162)
  const stone = tile(
    paintTexture(384, 384, (ctx) => {
      const image = ctx.createImageData(384, 384)
      const grid = Float32Array.from({ length: 256 * 256 }, () => rand() - 0.5)
      function noise(u: number, v: number, n: number) {
        const i = Math.floor(u * n),
          j = Math.floor(v * n)
        const a = u * n - i,
          b = v * n - j
        const x = i & (n - 1),
          y = (j & (n - 1)) * 256
        const nextX = (i + 1) & (n - 1),
          nextY = ((j + 1) & (n - 1)) * 256
        return (
          (1 - b) * (grid[y + x] * (1 - a) + grid[y + nextX] * a) +
          b * (grid[nextY + x] * (1 - a) + grid[nextY + nextX] * a)
        )
      }
      for (let i = 0; i < image.data.length; i += 4) {
        const u = ((i / 4) % 384) / 384,
          v = Math.floor(i / (4 * 384)) / 384
        const fold = noise(u, v, 4) + noise(u, v, 8) * 0.46 + noise(u, v, 32) * 0.09
        const layer = sandstone ? v + fold * 0.033 : u + fold * 0.31
        const grain = noise(u, v, 64) + noise(u, v, 128) * 0.68 + noise(u, v, 256) * 0.47
        const erosion = noise(u, v, 16) + 0.61 * noise(u, v, 32) + grain * 0.41
        const vein = Math.sin(Math.PI * 2 * layer * 29) + 0.7 * Math.sin(Math.PI * 2 * layer * 81)
        const light =
          202 + fold * 27 + erosion * 49 + grain * 44 + vein * (sandstone ? 12 : 5) + rand() * 17
        image.data[i] = image.data[i + 1] = image.data[i + 2] = light
        image.data[i + 3] = 255
      }
      ctx.putImageData(image, 0, 0)
    }),
  )
  return solid(stone)
}

// Each band steps inward at a different rate. The outcrops share the
// broad red and ochre strata but retain their own uneven silhouettes.
function sandstone(
  b: Batch,
  ground: Ground,
  x: number,
  z: number,
  radius: number,
  height: number,
  rand: Random,
) {
  const base = ground(x, z)
  const layers = [
    [0, 1],
    [0.16, 0.84],
    [0.2, 0.74],
    [0.51, 0.7],
    [0.59, 0.68],
    [0.63, 0.53],
    [0.91, 0.5],
    [1, 0.43],
  ]
  const colors = ['#b9522d', '#e68c50', '#b74928', '#e58447', '#ffb469', '#b95333', '#f49355']
  const n = 10
  const turn = rand() * Math.PI
  const rings = Array.from({ length: n }, (_, i) => {
    const a = turn + (i * 2 * Math.PI) / n
    const r = radius * (0.77 + 0.23 * rand())
    const h = height * (0.89 + 0.11 * rand())
    return layers.map(([level, w]): XYZ => {
      const size = r * w * (0.93 + 0.07 * rand())
      const px = x + Math.cos(a) * size
      const pz = z + Math.sin(a) * size
      // Bury the foot around the whole outcrop, leaving the strata level.
      const y = level ? base + h * level - 0.6 : Math.min(base, ground(px, pz)) - 2
      return [px, y, pz]
    })
  })
  for (let i = 0; i < n; i++) {
    const p = rings[i],
      q = rings[(i + 1) % n]
    const shade = 0.74 + 0.67 * Math.max(0, Math.cos(turn + ((i + 0.5) * 2 * Math.PI) / n + 1.1))
    for (let j = 0; j < colors.length; j++)
      b.quad(
        p[j],
        q[j],
        q[j + 1],
        p[j + 1],
        lit(colors[j], shade),
        undefined,
        i * 0.4,
        layers[j][0] * 2,
        (i + 1) * 0.4,
        layers[j + 1][0] * 2,
        lit(colors[j], shade * 1.21),
      )
    const top: XYZ = [x, base + height - 0.55, z]
    b.quad(p[7], q[7], top, top, '#f49b65')
  }
}

function arch(b: Batch, z: number) {
  // No support enters the fence. Even at the light poles the arch clears
  // the fixtures by over five metres.
  const top = [25, 35, 36, 35, 34.6, 31, 30, 28, 29, 33, 32, 42, 39, 40, 31]
  const base = [-1, -1, 11, 14, 18, 17.7, 19.9, 20.4, 22, 21, 20, 16, 9, -1, -1]
  const x = [-47, -23, -18, -16, -12, -9, -7, -2, 5, 7, 11, 16, 20, 23, 45]
  const bands = [
    '#723728',
    '#ad4b32',
    '#ca673c',
    '#933928',
    '#d48254',
    '#fba96c',
    '#cd6639',
    '#843420',
    '#b45335',
    '#ec7f42',
  ]
  const strata = [0, 0.12, 0.29, 0.31, 0.33, 0.44, 0.47, 0.68, 0.71, 0.85, 1]
  const rand = seeded(427)
  const stations = x.map((a, j) =>
    strata.map((t, k) => {
      const dip = Math.sin(j * 2.1 + k * 0.3) * t * (1 - t)
      const level = base[j] + (top[j] - base[j]) * t + dip * 2.5
      const depth = 5 + Math.abs(a) * 0.12 + 1.6 * Math.sin(t * 16) + 1.9 * rand()
      return (side: number): XYZ => [a + dip * 1.3, level, z + side * depth]
    }),
  )
  const p = (j: number, k: number, s: number) => stations[j][k](s)
  const last = bands.length
  for (let i = 1; i < x.length; i++) {
    for (const s of [-1, 1])
      for (let k = 0; k < last; k++) {
        const shade = (s > 0 ? 1.35 : 1.1) * (0.72 + rand() * 0.39)
        b.quad(
          p(i - 1, k, s),
          p(i, k, s),
          p(i, k + 1, s),
          p(i - 1, k + 1, s),
          lit(bands[k], shade),
          undefined,
          x[i - 1] / 35,
          strata[k],
          x[i] / 35,
          strata[k + 1],
          lit(bands[k], shade * 1.25),
        )
      }
    b.quad(p(i - 1, 0, 1), p(i, 0, 1), p(i, 0, -1), p(i - 1, 0, -1), '#612c24')
    b.quad(p(i - 1, last, 1), p(i, last, 1), p(i, last, -1), p(i - 1, last, -1), '#ed9150')
  }
}

function turbineBlades(base: THREE.Material) {
  const b = batch(base)
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3
    const p = (r: number, w: number): XYZ => [
      r * Math.cos(a) - w * Math.sin(a),
      r * Math.sin(a) + w * Math.cos(a),
      0.35 * w,
    ]
    b.quad(p(0, -0.9), p(0, 0.9), p(6, 2.15), p(6, -0.7), '#d9e6ed')
    b.quad(p(6, -0.7), p(6, 2.15), p(22, 1.1), p(22, 0.05), '#faf6f3')
    b.quad(p(22, 0.05), p(22, 1.1), p(26, 0.71), p(26, 0.26), '#f04721')
  }
  b.box([0, 0, 0], 3.1, 3.1, 2.7, '#faf5f2')
  const rotor = new THREE.Group()
  b.addTo(rotor)
  return rotor
}

export function canyon(
  parent: THREE.Group,
  fixed: THREE.Group,
  base: THREE.Material,
  open: OpenSite,
  ground: Ground,
) {
  const rand = seeded(531)
  const b = batch(base),
    rocks = batch(rockSurface(true))
  arch(rocks, -169)
  sandstone(rocks, ground, -45, -169, 26, 48, rand)
  sandstone(rocks, ground, 58, -164, 27, 40, rand)
  rocks.addTo(fixed)
  const blades = turbineBlades(base)
  const sites = [
    [80, 216],
    [107, 84],
    [74, -284],
    [-47, 468],
    [-211, 535],
    [-371, 471],
    [-508, -583],
    [-646, -590],
    [-873, -319],
    [-875, 147],
    [24, -423],
    [24, 356],
  ]
  const rotors = sites.map(([x, z], i) => {
    const floor = ground(x, z)
    const h = floor + 50 + (i % 3) * 7
    const nacelle = new THREE.Group()
    nacelle.position.set(x, h, z)
    nacelle.rotation.y = -0.47 + i * 0.1
    parent.add(nacelle)
    const rotor = blades.clone()
    rotor.position.z = 3.3
    nacelle.add(rotor)
    b.box([x, h, z], 3.4, 3.3, 5, '#f7efe6')
    for (let j = 0; j < 9; j++) {
      const p = (k: number, y: number, r: number): XYZ => [
        x + r * Math.cos((k * Math.PI * 2) / 9),
        y,
        z + r * Math.sin((k * Math.PI * 2) / 9),
      ]
      b.quad(
        p(j, floor - 1.5, 1.9),
        p(j + 1, floor - 1.5, 1.9),
        p(j + 1, h, 1.15),
        p(j, h, 1.15),
        lit('#f8f6ef', 0.55 + Math.max(0, 0.52 * Math.sin(j * 0.7))),
      )
    }
    return rotor
  })
  b.addTo(fixed)
  for (let x = -932; x < 206; x += 65) {
    for (let z = -650; z < 549; z += 66) {
      const a = x + rand() * 12,
        d = z + rand() * 12
      if (Math.abs(a) < 84 && Math.abs(d + 169) < 42) continue
      if (sites.some(([u, v]) => (a - u) ** 2 + (d - v) ** 2 < 55 ** 2)) continue
      const r = 14 + rand() * 18
      const detail = seeded(x * 2048 + z)
      if (open(a, d, r)) sandstone(rocks, ground, a, d, r, 17 + detail() ** 2 * 62, detail)
      else if (open(a, d, 8)) sandstone(rocks, ground, a, d, 8, 4 + detail() * 10, detail)
    }
    rocks.addTo(fixed)
  }
  return (time: number) => {
    for (let i = 0; i < rotors.length; i++) rotors[i].rotation.z = i * 0.87 - time * (0.64 + i * 0.012)
  }
}

// Connected, faceted ridges with a broken snow line. Their feet are buried
// in the same ground as the evergreens or below the lake.
function summit(b: Batch, x: number, z: number, radius: number, height: number, rand: Random) {
  const n = 24
  const angle = rand() * Math.PI
  // Fold both halves onto a shared, saw-toothed ridge instead of a
  // single conical peak. Vary its compass direction from hill to hill.
  const ridge = Array.from({ length: n / 2 + 1 }, (_, i): XYZ => {
    const d = radius * ((0.81 * i) / (n / 2) - 0.37)
    const crest = 0.87 + 0.062 * Math.cos(i * 1.38) + 0.084 * rand()
    return [x + Math.cos(angle) * d, height * crest, z + Math.sin(angle) * d]
  })
  const ring = Array.from({ length: n }, (_, i) => {
    const a = angle + Math.PI + (i * 2 * Math.PI) / n
    const peak = ridge[Math.min(i, n - i)]
    const r = radius * (0.8 + 0.2 * rand())
    const p = (w: number, h: number): XYZ => [
      peak[0] * (1 - w) + (x + Math.cos(a) * r) * w,
      h * height,
      peak[2] * (1 - w) + (z + Math.sin(a) * r) * w,
    ]
    const snow = 0.54 + 0.18 * rand()
    return [
      p(1, -0.18),
      p(0.54 + 0.19 * rand(), 0.26 + 0.15 * rand()),
      p(0.38 + rand() * 0.12, snow - 0.09),
      p(0.22 + rand() * 0.11, snow),
      p(0.07 + rand() * 0.1, 0.72 + 0.08 * rand()),
      peak,
    ]
  })
  for (const [i, side] of ring.entries()) {
    const near = ring[(i + 1) % n]
    const shade = 0.62 + 0.72 * Math.max(0, Math.cos((i * Math.PI * 2) / n + 0.83)) + 0.09 * (i % 2)
    const shades = ['#304f56', '#566673', '#78879c', '#cce8f4', '#f5fcff']
    for (let k = 0; k < shades.length; k++)
      b.quad(
        side[k],
        near[k],
        near[k + 1],
        side[k + 1],
        lit(shades[k], shade),
        undefined,
        i * 0.8,
        k,
        (i + 1) * 0.8,
        k + 1,
        lit(shades[k], shade * 1.4),
      )
  }
}

function suspension(b: Batch, z: number) {
  const steel = '#eff5ed'
  const teal = '#087e90'
  b.box([0, 39, z], 27, 3.1, 3.6, steel)
  b.box([0, 37.7, z], 24, 1.1, 3.8, teal)
  for (const side of [-1, 1]) {
    const foot = side * 20
    const crown = side * 10.8
    b.box([foot, 2, z], 6, 6, 8, teal)
    b.beam([foot, 1, z], [crown, 43, z], 3.35, steel)
    b.beam([foot, 1, z + 1.63], [crown, 43, z + 1.63], 0.62, teal)
    b.beam([foot, 1, z - 1.63], [crown, 43, z - 1.63], 0.62, teal)
    for (const dir of [-1, 1]) {
      b.box([side * 16, 0.44, z + dir * 66], 1.5, 1.6, 111, steel)
      for (let i = 0; i < 8; i++) {
        const s = z + dir * (23 + 13 * i)
        const y = 20 + i * 2.7
        b.beam([side * (20 - y * 0.21), y, z], [side * 16, 1, s], 0.24, steel)
        b.box([side * 16, 1.42, s], 1.1, 1.1, 1.9, teal)
      }
    }
  }
}

function sailboat(b: Batch, x: number, z: number, h: number, color: string) {
  b.box([x, -0.91, z], 14, 1.85, 3.8, '#fcf7e8')
  b.box([x, 0.5, z], 5, 1.4, 2.4, '#527580')
  b.beam([x, 0, z], [x, h, z], 0.15, '#dce6eb')
  b.quad([x + 0.3, 1.5, z], [x + 7, 1.5, z + 1], [x, h, z], [x, h, z], '#f7fcf5')
  b.quad([x - 0.3, 1.5, z], [x - 7, 1.5, z + 0.8], [x, h - 2, z], [x, h - 2, z], color)
}

function chalet(b: Batch, x: number, z: number, h: number) {
  const p = (dx: number, y: number, dz: number): XYZ => [x + dx, h + y, z + dz]
  const timber = '#633b26'
  const stucco = '#ffefc7'
  const roof = z < 0 ? '#9e452e' : '#555365'
  b.box(p(0, 1, 0), 11, 13, 15, '#f9e2bb')
  b.box(p(0, 7, 0), 11.3, 2.4, 15.4, '#854827')
  b.box(p(-3, 11, 3), 1, 5, 1, '#b6b0a1')
  b.box(p(-3, 13.6, 3), 1.34, 0.37, 1.34, timber)
  b.box(p(0, 3.1, 0), 11.5, 0.33, 15.5, timber)
  b.box(p(0, 5.95, 0), 11.6, 0.33, 15.6, timber)
  b.beam(p(0, 12, -9), p(0, 12, 9), 0.31, timber)
  // Frame subdivided panes and matching wooden shutters with coplanar
  // strips, keeping the details in the same draw call as the bridge.
  function windowAt(cx: number, cz: number, front: boolean) {
    const pt = (u: number, v: number): XYZ => p(front ? cx + u : cx, v, front ? cz : cz + u)
    function panel(a: number, bottom: number, c: number, top: number, color: string) {
      b.quad(pt(a, bottom), pt(c, bottom), pt(c, top), pt(a, top), color)
    }
    for (const s of [-1, 1]) {
      panel(s * 0.09, 3.7, s * 0.82, 5.5, '#29516a')
      panel(s * 0.82, 3.7, s * 0.96, 5.5, stucco)
      panel(s * 0.97, 3.55, s * 1.35, 5.65, '#355b46')
    }
    panel(-0.1, 3.7, 0.1, 5.5, stucco)
    panel(-1, 3.44, 1, 3.7, timber)
    panel(-1, 5.5, 1, 5.72, timber)
  }
  for (const s of [-1, 1]) {
    b.quad(p(0, 12, -9), p(0, 12, 9), p(7 * s, 7, 9), p(7 * s, 7, -9), lit(roof, s === 1 ? 0.7 : 1.12))
    b.beam(p(7 * s, 7, -9), p(7 * s, 7, 9), 0.39, timber)
    b.quad(p(-6, 7, s * 7.5), p(6, 7, s * 7.5), p(0, 12, s * 7.5), p(0, 12, s * 7.5), '#814228')
    b.box(p(0, 8.85, s * 7.65), 2.5, 1.8, 0.27, '#293f59')
    b.box(p(0, 9.2, s * 7.81), 0.16, 3.42, 0.24, stucco)
    for (const dx of [-1, 1]) {
      b.beam(p(0, 12, s * 9), p(dx * 7, 7, s * 9), 0.28, stucco)
      b.box(p(dx * 5.44, 3, s * 7.48), 0.45, 8, 0.45, timber)
    }
    for (const dx of [-3.4, 0, 3.4]) windowAt(dx, s * 7.56, true)
    // Front balcony and its rails. Leave the ground floor partly sunk
    // into the hill so the lowest corner never floats.
    b.box(p(0, 3.1, s * 8), 10, 0.36, 2, timber)
    b.box(p(0, 4.26, s * 8.91), 10, 0.15, 0.18, '#985b38')
    for (let i = -5; i <= 5; i++) b.box(p(i * 0.95, 3.7, s * 8.91), 0.14, 1.15, 0.14, timber)
  }
  for (const dz of [-5.3, -1.75, 1.75, 5.3]) windowAt(-5.56, dz, false)
}

export function lake(
  parent: THREE.Group,
  fixed: THREE.Group,
  base: THREE.Material,
  open: OpenSite,
  ground: Ground,
) {
  const b = batch(base),
    mountains = batch(rockSurface(false))
  const rand = seeded(826)
  for (const side of [-1, 1]) suspension(b, side * 201)
  for (const z of [-290, -245, -178, 121, 158, 225, 284]) {
    const x = 50 + rand() * 18
    if (open(x, z, 12)) chalet(b, x, z, ground(x, z))
  }
  b.addTo(fixed)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = side * (42 + i * 91)
      sailboat(b, -76 - rand() * 50, z, 16 + rand() * 10, i % 2 ? '#fb733b' : '#24b7e2')
    }
  }
  b.addTo(parent)
  for (const [x, z] of [
    [-350, -539],
    [-426, 68],
    [-357, 512],
    [-38, -805],
    [215, -733],
    [577, -974],
    [858, -914],
    [1056, -552],
    [1045, -235],
    [1030, 99],
    [968, 439],
    [643, 704],
    [384, 822],
    [17, 761],
  ]) {
    const r = [157, 120, 90].find((r) => open(x, z, r))
    if (!r) continue
    summit(mountains, x, z, r, ground(x, z) + r * (0.51 + rand() * 0.22), rand)
    mountains.addTo(parent)
  }
}
