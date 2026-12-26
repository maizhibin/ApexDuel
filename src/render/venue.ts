import * as THREE from 'three'
import { barrier, type Circuit, type Sample } from '../game/circuit.ts'
import { type Batch, batch, lit, paintTexture, seeded, solid, tile, type XYZ } from './graphics.ts'
import { place, trackPoint } from './road.ts'
import type { Surfaces } from './surfaces.ts'

function board(title: string, accent: string, background: string, start = false) {
  return solid(
    paintTexture(2048, 256, (ctx) => {
      const w = 2048
      ctx.fillStyle = background
      ctx.fillRect(0, 0, w, 256)
      for (const side of [0, 1]) {
        ctx.save()
        if (side) {
          ctx.translate(w, 0)
          ctx.scale(-1, 1)
        }
        ctx.transform(1, 0, -0.42, 1, 0, 0)
        ctx.fillStyle = accent
        ctx.fillRect(0, 0, 260, 256)
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(291 + i * 74, 0, 52 - i * 12, 256)
        }
        if (start) {
          for (let i = 0; i < 5; i++) {
            for (let j = 0; j < 5; j++) {
              if ((i + j) % 2 === 0) {
                ctx.fillStyle = '#ffffff'
                ctx.fillRect(487 + i * 52, j * 52, 52, 52)
              }
            }
          }
        }
        ctx.restore()
      }
      ctx.fillStyle = background === '#ffcf16' ? '#161d28' : '#fff'
      ctx.font = 'italic 900 187px Barlow, sans-serif'
      ctx.textAlign = 'center'
      ctx.letterSpacing = start ? '10px' : '4px'
      ctx.fillText(title, 1016, 195, start ? 575 : 1024)
      ctx.fillStyle = '#ffffff15'
      ctx.fillRect(0, 0, 2048, 109)
      ctx.fillStyle = '#141b2626'
      ctx.fillRect(0, 242, 2048, 14)
    }),
  )
}

function supporters() {
  return solid(
    tile(
      paintTexture(1024, 512, (ctx) => {
        const rand = seeded(497)
        const shirts = [
          '#f53031',
          '#1978d0',
          '#f8f9f3',
          '#f8bb18',
          '#f8f9fa',
          '#dc2622',
          '#171a25',
          '#195d9a',
          '#31456f',
          '#fc6033',
          '#63bbc1',
        ]
        const skin = ['#86563c', '#d89c75', '#ffca99', '#ab7653', '#f8b57b']
        ctx.fillStyle = '#182639'
        ctx.fillRect(0, 0, 1024, 512)
        for (let r = 0; r < 15; r++) {
          ctx.fillStyle = '#465465'
          ctx.fillRect(0, r * 35 + 2, 1024, 7)
          for (let i = 0; i < 47; i++) {
            const x = i * 22 + rand() * 9
            const y = r * 35 + rand() * 10 + 8
            const shirt = shirts[Math.floor(rand() * shirts.length)]
            if (rand() < 0.08) continue
            ctx.fillStyle = shirt
            ctx.beginPath()
            ctx.roundRect(x - 10, y + 9, 20, 27, 6)
            ctx.fill()
            ctx.fillStyle = '#171a2748'
            ctx.fillRect(x - 10, y + 16, 6, 17)
            ctx.fillRect(x - 10, y + 28, 20, 5)
            ctx.fillStyle = skin[Math.floor(rand() * skin.length)]
            ctx.beginPath()
            ctx.ellipse(x, y + 5, 5, 6, 0, 0, Math.PI * 2)
            ctx.fill()
            ctx.fillStyle = rand() < 0.7 ? '#231c23' : shirt
            ctx.fillRect(x - 5, y - 2, 11, 5)
            if (rand() < 0.13) {
              ctx.strokeStyle = '#f8bb90'
              ctx.lineWidth = 3
              ctx.beginPath()
              ctx.moveTo(x - 8, y + 12)
              ctx.lineTo(x - 14, y - 6)
              ctx.moveTo(x + 7, y + 12)
              ctx.lineTo(x + 16, y - 9)
              ctx.stroke()
            }
          }
          ctx.fillStyle = '#131a2775'
          ctx.fillRect(0, r * 35 + 32, 1024, 4)
        }
        for (let x = 0; x < 1024; x += 512) {
          ctx.fillStyle = '#b9b9af'
          ctx.fillRect(x, 0, 27, 512)
          ctx.fillStyle = '#55585f'
          for (let y = 0; y < 512; y += 18) ctx.fillRect(x, y, 27, 7)
        }
        const grad = ctx.createLinearGradient(0, 0, 0, 512)
        grad.addColorStop(0, '#14202ac4')
        grad.addColorStop(1, '#11192800')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, 1024, 512)
      }),
    ),
  )
}

function createBrands() {
  return [
    board('APEX', '#ffcb12', '#131927'),
    board('VECTOR', '#eb2344', '#151e33'),
    board('STRADA', '#191e2a', '#ffcf16'),
    board('PULSE', '#fff', '#1168df'),
    board('APEX DUEL', '#131721', '#fa342c'),
  ]
}

function sideBanner(
  b: Batch,
  pt: Sample,
  x: number,
  side: number,
  y: number,
  w: number,
  h: number,
  map: THREE.Material,
) {
  const e = (dx: number, dy: number) => place(pt, x, y + dy, dx * side)
  b.quad(e(w / 2, 0), e(-w / 2, 0), e(-w / 2, h), e(w / 2, h), '#ffffff', map)
}

type Materials = ReturnType<typeof createBrands>

function addStand(
  b: Batch,
  pt: Sample,
  side: number,
  brands: Materials,
  crowd: THREE.Material,
  n: number,
) {
  const p = (d: number, y: number, s: number) => place(pt, side * d, y, s)
  const angle = Math.atan2(pt.tx, -pt.tz)
  const w = 9
  const end = (n * w) / 2
  const pale = '#f1f4f8',
    steel = '#9eaab2'
  b.box(p(23, 1.33, 0), 16.4, 2.78, end * 2, '#b4b9bc', angle)
  b.box(p(30, 6, 0), 2.4, 11.8, end * 2, '#3c485b', angle)
  b.quad(
    p(15, 2.7, -end),
    p(15, 2.7, end),
    p(29.3, 10.6, end),
    p(29.3, 10.6, -end),
    '#ffffff',
    crowd,
    0,
    0,
    n * 0.33,
    1,
  )
  b.quad(p(15, 2.7, -end), p(15, 2.7, end), p(15, 2.95, end), p(15, 2.95, -end), steel)
  for (const f of [-end, end]) {
    b.quad(p(15, 2.5, f), p(31, 2.4, f), p(31, 10.6, f), p(29.3, 10.6, f), '#9198a1')
  }
  const fascia = (s: number) => p(13.8, 14.7, s)
  for (let i = 0; i < n; i++) {
    const s = i * w - end
    const t = s + w
    b.box(p(28.3, 7.3, s), 0.36, 14.9, 0.36, '#c6cbd0', angle)
    b.beam(p(28.3, 12, s), p(15.2, 14.49, s), 0.21, pale)
    b.beam(p(28.3, 14.65, s), p(32.1, 12.2, s), 0.23, steel)
    b.beam(p(28.3, 14.65, s), p(21.4, 13.42, s), 0.15, steel)
    b.quad(p(32, 12.2, s), p(32, 12.2, t), fascia(t), fascia(s), '#667288')
    b.beam(p(32, 12.1, s), fascia(s), 0.27, '#949fb0')
    for (let j = 1; j < 4; j++) {
      b.beam(p(32, 12.09, s + (j * w) / 4), p(13.84, 14.61, s + (j * w) / 4), 0.1, '#99a4b3')
    }
    for (const d of [17.4, 24.8]) {
      const y = 14.55 - 0.138 * (d - 13.8)
      b.beam(p(d, y, s), p(d, y, t), 0.14, '#c6cfd8')
      b.beam(p(d, y - 0.08, s + 0.38), p(d, y - 0.08, t - 0.38), 0.078, '#fffcdf')
    }
    b.quad(fascia(s), fascia(t), p(13.8, 15.29, t), p(13.8, 15.29, s), i % 4 === 1 ? '#ffcf11' : pale)
    b.quad(p(32, 12.25, s), p(32, 12.25, t), p(13.8, 15.29, t), p(13.8, 15.29, s), '#f9ffff')
    b.quad(p(14.15, 13.86, s), p(14.15, 13.86, t), p(14, 14.7, t), p(14, 14.7, s), '#2c3746')
    b.beam(p(14, 13.91, s), p(14, 14.67, t), 0.067, pale)
    b.beam(p(14, 14.67, s), p(14, 13.91, t), 0.067, pale)
    b.beam(p(14, 13.91, s), p(14, 13.91, t), 0.098, steel)
    sideBanner(
      b,
      { ...pt, x: p(0, 0, s + w / 2)[0], z: p(0, 0, s + w / 2)[2] },
      14.65 * side,
      side,
      1.24,
      w,
      1.27,
      brands[Math.floor(i / 3) % brands.length],
    )
  }
}

function pitLane(b: Batch, brands: Materials) {
  const white = '#e5ebed',
    dark = '#152033',
    glass = '#355779'
  const zMin = -61
  const count = 17
  b.box([24, 3.6, 8], 14, 7.34, 138, '#ccd4d9')
  for (let i = 0; i < count; i++) {
    const z = zMin + i * 8 + 4
    b.box([16.98, 2.08, z], 0.22, 4.17, 7.44, dark)
    b.box([16.8, 4.32, z], 0.7, 0.44, 8, i % 4 < 2 ? '#ef352e' : '#095dcb')
    for (let j = 0; j < 3; j++) {
      b.box([16.7, 5.74, z - 2.6 + j * 2.6], 0.65, 2.1, 2.51, glass)
    }
    b.box([17, 6.88, z], 2, 0.4, 8, white)
    b.box([17, 7.46, z], 2, 1.14, 8, dark)
    sideBanner(b, { x: 0, z, tx: 0, tz: -1, bend: 0 }, 15.95, 1, 6.96, 8, 1.08, brands[1 + (i % 4)])
    if (i % 2 === 0) {
      b.beam([21, 7.98, z], [18, 10.44, z], 0.21, white)
      b.beam([21, 7.98, z], [23, 10.08, z], 0.17, white)
      b.quad(
        [15, 10.9, z - 7.8],
        [15, 10.9, z + 7.8],
        [26, 9.28, z + 7.8],
        [26, 9.28, z - 7.8],
        '#627284',
      )
      b.box([15, 10.96, z], 0.25, 0.45, 15.6, white)
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = 8 + i * 2.75
    const x = 24.55
    b.box([x, y, -39], 12.8, 2.7, 15.4, i === 1 ? '#374860' : '#243854')
    b.box([x, y + 0.26, -39], 13, 1, 15.6, '#5387ac')
    for (let v = -6; v <= 6; v += 2) {
      b.box([x + v, y, -31.13], 0.12, 2.75, 0.18, '#131d2e')
      b.box([x - 6.51, y, -39 + v], 0.16, 2.75, 0.12, '#131d2e')
    }
    b.box([x, y - 1.1, -39], 14.8, 0.39, 17, i === 4 ? '#ee292d' : white)
  }
  b.box([24, 20.43, -39], 16, 0.9, 17.5, white)
  b.box([24, 21.22, -39], 13, 0.94, 14, dark)
  b.box([24, 23.9, -40], 0.24, 6.7, 0.24, white)
  for (let i = 0; i < 4; i++) b.box([20 + i * 2.8, 22.1, -35], 0.1, 2.9, 0.1, dark)
}

function flag(b: Batch, p: XYZ, color: string, height: number, width: number) {
  const [x, y, z] = p
  b.box([x, y + height / 2, z], 0.078, height, 0.078, '#f0f1ec')
  function point(i: number, v: number): XYZ {
    return [
      x + (width * i) / 6,
      y + height - 0.04 + Math.sin(i * 1.14) * 0.1 - v * width * 0.61,
      z + 0.26 * Math.sin(i * 1.25),
    ]
  }
  for (let i = 0; i < 6; i++) {
    b.quad(
      point(i, 0),
      point(i + 1, 0),
      point(i + 1, 1),
      point(i, 1),
      lit(color, 1 + Math.sin(i) * 0.24),
    )
    if (i === 1 || i === 3) {
      const patch = (u: number, v: number): XYZ => {
        const pt = point(u, v)
        pt[2] += 0.035
        return pt
      }
      b.quad(
        patch(i + 0.5, 0.23),
        patch(i + 1, 0.23),
        patch(i + 0.45, 0.77),
        patch(i - 0.05, 0.77),
        '#ffffff',
      )
    }
  }
}

function gantry(b: Batch, pt: Sample, mat: Surfaces, map: THREE.Material, start: boolean) {
  const angle = Math.atan2(pt.tx, -pt.tz)
  const p = (x: number, y: number, s = 0) => place(pt, x, y, s)
  const box = (x: number, y: number, s: number, w: number, h: number, d: number, color: string) =>
    b.box(p(x, y, s), w, h, d, color, angle)
  const w = 12.34,
    h = start ? 5.82 : 5.38
  for (const side of [-1, 1]) {
    const x = side * 12
    for (const d of [-0.7, 0.7]) {
      box(x, 3.95, d, 0.38, 8.1, 0.32, '#98a2ac')
      box(x - side * 0.26, 3.94, d, 0.12, 8, 0.12, '#f8f6f2')
    }
    for (let i = 0; i < 7; i++) {
      b.beam(p(x, i, -0.72), p(x, i + 1, 0.72), 0.135, '#a2aab0')
      b.beam(p(x, i, 0.72), p(x, i + 1, -0.72), 0.135, '#a2aab0')
    }
  }
  box(0, h + 1.23, 0, 2 * w, 2.63, 1.6, '#171c27')
  box(0, h + 2.64, 0, 2 * w + 0.14, 0.1, 1.8, '#c5cad0')
  box(0, h - 0.1, -0.68, 2 * w, 0.16, 0.29, '#99a1ac')
  b.quad(p(-w, h, -0.83), p(w, h, -0.83), p(w, h + 2.5, -0.83), p(-w, h + 2.5, -0.83), '#fff', map)
  if (start) {
    box(0, h - 0.68, -0.54, 4.64, 1.4, 0.66, '#171a23')
    for (let i = 0; i < 5; i++) box((i - 2) * 0.86, h - 0.68, -0.96, 0.75, 1.42, 0.4, '#090e15')
    for (let i = 0; i < 23; i++) {
      const x = -11.5 + i
      b.beam(p(x, h + 2.65, -0.46), p(x + 1, h + 3.12, -0.46), 0.055, '#b5bdc6')
      b.beam(p(x, h + 3.12, -0.46), p(x + 1, h + 2.65, -0.46), 0.055, '#b5bdc6')
    }
    box(0, h + 3.14, -0.46, 23.5, 0.073, 0.073, '#626772')
  }
  b.quad(
    p(-11.35, 0.034, 2.3),
    p(11.35, 0.034, 2.3),
    p(11.35, 0.034, 5.08),
    p(-11.35, 0.034, 5.08),
    '#152338',
    mat.shadow,
  )
}

function startLights(parent: THREE.Group) {
  const off = new THREE.MeshBasicMaterial({ color: '#3e2025' })
  const red = new THREE.MeshBasicMaterial({ color: '#ff1414' })
  const green = new THREE.MeshBasicMaterial({ color: '#53ff69' })
  const disks: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = []
  const lens = new THREE.CircleGeometry(0.244, 24)
  for (let i = 0; i < 5; i++) {
    for (let n = 0; n < 2; n++) {
      const m = new THREE.Mesh(lens, off)
      m.position.set((i - 2) * 0.86, 5.44 - n * 0.608, 0.17)
      parent.add(m)
      disks.push(m)
    }
  }
  return (state: number) => {
    for (const [i, disk] of disks.entries()) {
      disk.material = state === 6 ? green : i < state * 2 ? red : off
    }
  }
}

function observationWheel(parent: THREE.Group, mat: Surfaces) {
  const b = batch(mat.base)
  const wheel = new THREE.Group()
  const color = '#eeeae4',
    red = '#e94144'
  const radius = 20.2
  const n = 32
  function pt(i: number, r: number, z = 0): XYZ {
    const angle = (i * Math.PI * 2) / n
    return [r * Math.sin(angle), r * Math.cos(angle), z]
  }
  for (let i = 0; i < n; i++) {
    for (const z of [-1.06, 1.06]) {
      b.beam(pt(i, radius, z), pt(i + 1, radius, z), 0.24, color)
      b.beam(pt(i, radius - 2.3, z), pt(i + 1, radius - 2.3, z), 0.16, red)
      b.beam(pt(i, radius, z), pt(i + 1, radius - 2.3, z), 0.14, color)
      b.beam(pt(i, radius - 2.3, z), pt(i + 1, radius, z), 0.14, color)
      b.beam(pt(i, radius, z), pt(i, 0.65, z), i % 2 === 0 ? 0.11 : 0.065, i % 4 === 0 ? red : color)
    }
    b.box(pt(i, radius + 0.5), 1.36, 1.54, 2.85, [red, '#ffd224', '#20a9e2', red][i % 4])
    b.box(pt(i, radius + 0.56), 1.39, 0.73, 2.9, '#243c52')
  }
  b.box([0, 0, 0], 3.48, 3.48, 4.43, red)
  b.addTo(wheel)
  wheel.position.set(-44, 24, -137)
  wheel.rotation.y = 0.47
  parent.add(wheel)
  const legs = new THREE.Group()
  for (const s of [-1, 1]) {
    b.beam([s * 10, -24, 4], [0, 0, 2.2], 1.02, color)
    b.beam([s * 10, -24, -4], [0, 0, -2.2], 1.02, color)
  }
  b.addTo(legs)
  legs.position.copy(wheel.position)
  legs.rotation.y = wheel.rotation.y
  parent.add(legs)
  return wheel
}

function treeLine(parent: THREE.Group, circuit: Circuit, map: THREE.Texture) {
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const foliage = solid(map, { alphaTest: 0.52, alphaToCoverage: true })
  const shade = solid(
    paintTexture(128, 128, (ctx) => {
      const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      gradient.addColorStop(0, '#111934bb')
      gradient.addColorStop(0.72, '#101b2b65')
      gradient.addColorStop(1, '#15213500')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 128, 128)
    }),
    { transparent: true, depthWrite: false, forceSinglePass: true },
  )
  const b = batch(foliage)
  const rand = seeded(89)
  const regions = [
    [10, 418],
    [427, 830],
    [840, 1432],
    [1447, 1758],
  ]
  for (let s = 0; s < circuit.length; s += 6 + rand() * 4) {
    for (const side of [-1, 1]) {
      if (s < 85 || s > circuit.length - 103) continue
      for (let i = 0; i < 3; i++) {
        const d = side * (17 + rand() * 14 + 14 * i)
        const loc = circuit.at(s + rand() * 8, d)
        const type = Math.floor(rand() * 4)
        const [left, right] = regions[type]
        const h = (8 + rand() * 7) * (1 + i * 0.24)
        const r = (h * (right - left)) / 1774
        // Leave the neighbouring straight and any trackside buildings clear.
        if (
          circuit.samples.some(
            (p, j) => j % 6 === 0 && (p.x - loc.x) ** 2 + (p.z - loc.z) ** 2 < (14 + r) ** 2,
          )
        )
          continue
        if (loc.x < 36 && loc.x > -39 && loc.z > -85 && loc.z < 95) continue
        const color = lit('#ffffff', 0.74 + rand() * 0.34)
        const reach = h * 0.38
        const x = loc.x + r * 0.48,
          z = loc.z - r * 0.27
        b.quad(
          [x - reach, -0.048, z + r],
          [x + reach, -0.048, z + r],
          [x + reach, -0.048, z - r],
          [x - reach, -0.048, z - r],
          '#ffffff',
          shade,
        )
        for (let j = 0; j < 2; j++) {
          const a = Math.atan2(loc.tx, -loc.tz) + j * Math.PI * 0.5 + 0.48
          const x = Math.cos(a) * r,
            z = Math.sin(a) * r
          b.quad(
            [loc.x - x, -0.35, loc.z - z],
            [loc.x + x, -0.35, loc.z + z],
            [loc.x + x, h, loc.z + z],
            [loc.x - x, h, loc.z - z],
            lit(color, 0.66),
            foliage,
            left / 1774,
            0.015,
            right / 1774,
            1,
            color,
          )
        }
      }
    }
    if (s % 130 < 10) b.addTo(parent)
  }
  b.addTo(parent)
}

export function addVenue(parent: THREE.Group, circuit: Circuit, mat: Surfaces, trees: THREE.Texture) {
  const brands = createBrands()
  const crowd = supporters()
  const b = batch(mat.base)
  const { at, length } = circuit
  const gantryMaterial = board('START', '#ffcc0a', '#121928', true)
  const start = gantryMaterial.map
  const finish = board('FINISH', '#ffcc0a', '#121928', true).map
  gantry(b, at(1), mat, gantryMaterial, true)
  addStand(b, at(0), -1, brands, crowd, 14)
  pitLane(b, brands)
  for (let i = 0; i < 11; i++) {
    const s = i * 9 - 34
    flag(b, [-13.53, 0, -s], ['#ffca12', '#ec263e', '#167bf7'][i % 3], 7.36, 2.22)
    flag(b, [15.63, 10.9, -s], ['#1270eb', '#f43535', '#ffcf18'][i % 3], 3.22, 2.28)
  }
  for (const side of [-1, 1]) {
    for (let n = 0; n < 22; n++) {
      const s = n * 8 - 94
      sideBanner(
        b,
        at(s),
        side * (barrier - 0.04),
        side,
        0.12,
        8,
        0.91,
        brands[Math.floor(n / 3) % brands.length],
      )
    }
  }
  b.addTo(parent)
  for (let i = 1; i <= 3; i++) {
    const s = length * i * 0.247
    gantry(b, at(s), mat, brands[i], false)
    b.addTo(parent)
  }
  for (let s = 128; s < length - 133; s += 54) {
    const side = Math.floor(s / 54) % 2 === 0 ? 1 : -1
    if (
      Math.abs(at(s).bend) < 0.003 &&
      Math.abs(at(s - 22).bend) < 0.003 &&
      Math.abs(at(s + 22).bend) < 0.003
    ) {
      if (s % 162 < 54) addStand(b, at(s), side, brands, crowd, 5)
      for (let i = -2; i <= 2; i++) {
        sideBanner(
          b,
          at(s + 8 * i),
          side * (barrier - 0.04),
          side,
          0.12,
          8,
          0.91,
          brands[Math.floor(s / 54) % brands.length],
        )
        flag(b, trackPoint(circuit, s + 8 * i, side * 13), i % 2 === 0 ? '#ef3a26' : '#ffcd05', 6.5, 2)
      }
    }
    b.addTo(parent)
  }
  treeLine(parent, circuit, trees)
  const wheel = observationWheel(parent, mat)
  const lights = startLights(parent)
  const setFinish = (show: boolean) => {
    gantryMaterial.map = show ? finish : start
  }
  function dispose() {
    start?.dispose()
    finish?.dispose()
  }
  return { wheel, lights, setFinish, dispose }
}
