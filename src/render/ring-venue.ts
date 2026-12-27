import * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import type { spectators } from './crowd.ts'
import { batch, lit, paintTexture, solid, type XYZ } from './graphics.ts'
import { addValley, drawPanes } from './ring-valley.ts'

// Forward metres from T13, then signed distances across the track. These
// gaps in the woodland follow the apron, spectator car park and open fields
// visible in the Rhineland-Palatinate DOP20 orthophotos.
export const ringClearings = [
  [-67, 78, 10, 49],
  [-68, 79, -59, -9],
  [1846, 1882, -48, 48],
  [1881, 1962, 14, 78],
  [3780, 3891, 14, 20],
  [3811, 4007, -21, -9],
  [3883, 4007, -74, -21],
  [3993, 4012, 10, 36],
  [7692, 7964, 11, 99],
  [7764, 7938, -124, -18],
  [7944, 8036, -132, 118],
  [8031, 8048, 10, 45],
  [8044, 8066, 10, 22],
  [8031, 8147, -121, -11],
  [8127, 8145, -101, -46],
  [8132, 8147, -101, -46],
  [14142, 14269, -52, -11],
  [14267, 14357, -74, -9],
  [17864, 17896, -56, 56],
  [18028, 18118, -46, 34],
  [18104, 18964, -93, -9],
  [18105, 19249, 10, 100],
  [19254, 19421, 10, 60],
] as const

const pale = '#e3e6e3',
  steel = '#818d94',
  ink = '#1c2630',
  red = '#df3235'
const lettering = [
  'T13',
  'TEST & PERFORMANCE CENTER',
  'NORDSCHLEIFE',
  'DÖTTINGER HÖHE',
  'AREMBERG',
  'HOTEL',
] as const
const rows = 8
export function t13Board(title: 'START' | 'FINISH') {
  return solid(
    paintTexture(2048, 256, (ctx) => {
      ctx.fillStyle = '#181d23'
      ctx.fillRect(0, 0, 2048, 256)
      ctx.save()
      ctx.transform(1, 0, -0.21, 1, 0, 0)
      ctx.fillStyle = '#dc252d'
      ctx.fillRect(0, 0, 382, 256)
      ctx.fillRect(400, 0, 12, 256)
      for (const x of [466, 1190]) {
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 6; j++) {
            ctx.fillStyle = (i + j) % 2 ? '#f1f4ee' : '#090f14'
            ctx.fillRect(x + i * 43, j * 43, 43, 43)
          }
      }
      ctx.restore()
      ctx.fillStyle = '#fdfcf8'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'italic 900 176px Barlow, sans-serif'
      ctx.fillText('T13', 163, 125, 275)
      ctx.fillText(title, 860, 125, 501)
      ctx.font = 'italic 900 102px Barlow, sans-serif'
      ctx.fillText('NORDSCHLEIFE', 1667, 97, 642)
      ctx.font = '900 62px Barlow, sans-serif'
      ctx.fillText('20.832 KM', 1667, 188)
      for (const x of [1348, 1854]) {
        ctx.fillStyle = '#d32626'
        ctx.fillRect(x, 181, 135, 12)
        ctx.fillStyle = '#ffbc15'
        ctx.fillRect(x, 193, 135, 12)
      }
    }),
  )
}

function signs() {
  return solid(
    paintTexture(1024, 128 * rows, (ctx) => {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'italic 900 96px Barlow, sans-serif'
      for (const [i, label] of lettering.entries()) {
        const y = i * 128
        ctx.fillStyle = i === 0 ? '#c7252e' : i === 3 ? '#095496' : '#18222b'
        ctx.fillRect(0, y, 1024, 128)
        ctx.fillStyle = i === 3 ? '#ffcf31' : i === 0 ? '#ffffff' : '#ff3741'
        for (const x of [15, 979]) ctx.fillRect(x, y + 8, 30, 112)
        ctx.fillStyle = '#ffffff'
        ctx.save()
        ctx.translate(512, y + 64)
        if (i === 0 || i === 5) ctx.scale(2.3, 1)
        if (i === 4) ctx.scale(1.5, 1)
        ctx.fillText(label, 0, 0, 890)
        ctx.restore()
      }
      drawPanes(ctx)
    }),
  )
}

type Crowd = ReturnType<typeof spectators>

// Build in the forward frame even for a reverse race. Rotate positions and
// headings together so both directions see the same side of each structure.
export function addRingVenue(
  parent: THREE.Group,
  circuit: Circuit,
  base: THREE.Material,
  crowd: Crowd,
  atlas = signs(),
) {
  const sign = circuit.reversed ? -1 : 1
  const { groundAt } = circuit
  const b = batch(base)
  const sample = (s: number, d = 0) => circuit.at(sign * s, sign * d)
  function flush(name: string) {
    const group = new THREE.Group()
    group.name = name
    b.addTo(group)
    parent.add(group)
    return group
  }
  function label(i: number, a: XYZ, c: XYZ, height: number) {
    b.quad(
      a,
      c,
      [c[0], c[1] + height, c[2]],
      [a[0], a[1] + height, a[2]],
      '#ffffff',
      atlas,
      0,
      1 - (i + 1) / rows,
      1,
      1 - i / rows,
    )
  }
  function site(s: number, d = 0) {
    const pt = sample(s, d)
    const level = groundAt(pt.x, pt.z)
    const angle = Math.atan2(sign * pt.tx, -sign * pt.tz)
    const p = (x: number, y: number, f: number): XYZ => [
      pt.x + sign * (f * pt.tx - x * pt.tz),
      level + y,
      pt.z + sign * (f * pt.tz + x * pt.tx),
    ]
    return { p, angle, level }
  }
  function visitors(s: number, d: number, rows: number) {
    crowd.fill(sample(s), sign * Math.sign(d), 2, { distance: Math.abs(d), rows, groundAt })
  }

  // The former 105 m T13 stand is now a solar array above a small paddock.
  // The lower edge runs obliquely to the road, ~20 m out at the downhill
  // end and ~27 m out at the top. The slab follows the climb continuously.
  const front = (s: number) => 23.1 + 0.068 * s
  const level = (s: number) => sample(s, circuit.wall).height + 0.08
  const apron = (s: number, d: number, h = 0): XYZ => [sign * d, level(s) + h, -sign * s]
  const inner = (s: number) => sign * sample(s).x + circuit.wall + 0.72
  for (let s = -62; s < 70; s += 2) {
    const t = s + 2
    const stripe = (a: number, c: number, h: number, color: string) =>
      b.quad(
        apron(s, inner(s) + a, h),
        apron(s, inner(s) + c, h),
        apron(t, inner(t) + c, h),
        apron(t, inner(t) + a, h),
        color,
      )
    const x = inner(s),
      z = inner(t)
    b.quad(
      apron(s, x),
      apron(s, front(s) + 0.45),
      apron(t, front(t) + 0.45),
      apron(t, z),
      s % 8 ? '#aaa9a6' : '#aeaeab',
    )
    b.quad(apron(s, x, -1.2), apron(t, z, -1.2), apron(t, z), apron(s, x), '#6b7176')
    const d = front(s) + 0.45,
      e = front(t) + 0.45
    b.quad(apron(s, d, -4), apron(t, e, -4), apron(t, e), apron(s, d), '#81878a')
    stripe(0, 3.9, 0.01, '#80868a')
    stripe(3.71, 3.82, 0.025, pale)
    if (s % 4) stripe(1.83, 1.94, 0.025, pale)
  }
  for (const s of [-62, 70]) {
    const x = inner(s),
      d = front(s) + 0.45
    b.quad(apron(s, x, -4), apron(s, d, -4), apron(s, d), apron(s, x), '#777d81')
  }
  const panel = (s: number, d: number, h = 0) => apron(s, front(s) + d, 1.02 + d * 0.49 + h)
  for (let section = 0; section < 5; section++) {
    const start = -51 + section * 21
    const end = start + 19.45
    for (const d of [0, 9.63]) {
      b.quad(
        panel(start, d, -15),
        panel(end, d, -15),
        panel(end, d),
        panel(start, d),
        d ? '#737678' : '#d0d1cc',
      )
      b.beam(panel(start, d), panel(end, d), 0.13, steel)
    }
    for (const s of [start, end])
      b.quad(panel(s, 0, -15), panel(s, 9.63, -15), panel(s, 9.63), panel(s, 0), '#a2a4a3')
    b.quad(
      panel(start, 0, -0.06),
      panel(end, 0, -0.06),
      panel(end, 9.63, -0.06),
      panel(start, 9.63, -0.06),
      '#aab2b7',
    )
    // Five banks, each 17 × 6 modules. Vary the reflected sky across cells
    // with vertex colours rather than creating a mesh per photovoltaic unit.
    for (let i = 0; i < 17; i++) {
      const s = start + i * 1.145,
        t = s + 1.104
      for (let j = 0; j < 6; j++) {
        const d = j * 1.605,
          e = d + 1.56
        const light = 0.84 + 0.09 * Math.sin(i * 3.7 + j * 0.61)
        b.quad(
          panel(s, d),
          panel(t, d),
          panel(t, e),
          panel(s, e),
          lit('#1d3449', light),
          base,
          0,
          0,
          1,
          1,
          lit('#506a85', light),
        )
      }
    }
    if (section === 4) continue
    for (let k = 0; k < 25; k++) {
      const d = k * 0.4
      b.quad(panel(end, d, -0.2), panel(end + 1.55, d, -0.2), panel(end + 1.55, d), panel(end, d), steel)
      b.quad(
        panel(end, d),
        panel(end + 1.55, d),
        panel(end + 1.55, d + 0.4, -0.196),
        panel(end, d + 0.4, -0.196),
        pale,
      )
    }
    for (const s of [end + 0.13, end + 1.42]) {
      b.beam(panel(s, 0, 1), panel(s, 9.63, 1), 0.058, pale)
      for (let d = 0; d < 10; d += 2.4) b.beam(panel(s, d), panel(s, d, 1), 0.05, steel)
    }
  }

  // Timing cabin, glazing, narrow overhang and aerial at the uphill end.
  const box = (s: number, d: number, h: number, w: number, y: number, l: number, color: string) =>
    b.box(apron(s, d, h), w, y, l, color)
  const booth = 58
  box(booth, 21.8, 1.4, 8.2, 5.65, 8.7, '#cccfc9')
  box(booth, 21.8, 3.62, 8.36, 1.53, 8.88, '#344e5a')
  for (const side of [-1, 1]) {
    for (let i = -3; i <= 3; i += 1.5) {
      box(booth + i, 21.8 + side * 4.2, 3.62, 0.1, 1.59, 0.085, steel)
      box(booth + side * 4.46, 21.8 + i, 3.62, 0.085, 1.59, 0.1, steel)
    }
    const s = booth + side * 4.39
    label(0, apron(s, 21.8 + side * 3.8, 0.5), apron(s, 21.8 - side * 3.8, 0.5), 1.85)
  }
  box(booth, 21.8, 4.56, 9.5, 0.37, 9.8, ink)
  box(booth, 21.8, 4.81, 9.56, 0.13, 9.88, red)
  box(booth, 17.63, 2.75, 0.15, 0.18, 8.8, red)
  box(booth - 2.35, 17.64, 1.38, 0.2, 2.48, 2.27, ink)
  for (const s of [-2.86, -1.83]) box(booth + s, 17.51, 1.6, 0.08, 1.8, 0.89, '#527080')
  for (let i = 0; i < 9; i++) box(booth + 1.61, 17.59, 0.26 + i * 0.274, 0.16, 0.24, 4.23, '#949ea3')
  box(booth, 23, 7.4, 0.11, 5.3, 0.11, steel)
  for (const h of [8.7, 9.2, 9.7]) box(booth, 23, h, 1.32, 0.06, 0.06, steel)
  for (const s of [-28, 0, 28]) {
    label(1, apron(s + 9, front(s + 9) - 0.08, 0.06), apron(s - 9, front(s - 9) - 0.08, 0.06), 0.92)
  }
  for (const s of [29, 35]) {
    box(s, 17.7, 1.12, 0.77, 2.24, 1.08, pale)
    box(s, 17.3, 1.58, 0.12, 0.91, 0.93, ink)
    b.box(apron(s, 17.2, 1.84), 0.12, 0.09, 0.58, lit('#51e1aa', 2.4))
    b.beam(apron(s + 0.35, 17.16, 1.47), apron(s + 0.72, 16.9, 0.41), 0.07, ink)
    b.beam(apron(s + 0.72, 16.9, 0.41), apron(s + 0.21, 17.1, 0.82), 0.07, ink)
  }
  for (const s of [-29, -7, 13])
    crowd.fill(sample(s), sign, 2, { distance: 14.6, rows: 1, groundAt: (_x, z) => level(-sign * z) })
  flush('T13')

  addValley({ b, atlas, site, sample, groundAt, label, flush })

  // Brünnchen. Fans stand on the outside of the first right-hander, in
  // front of the gravel car park and its line of campers and pop-up tents.
  for (const s of [14182, 14206, 14233, 14259, 14283, 14303, 14323, 14343]) visitors(s, -15.1, 3)
  const roofs = ['#e6422f', '#faf6e7', '#2c6094', '#ffbe28']
  for (let i = 0; i < 9; i++) {
    const s = 14271 + i * 9.2
    const { p, angle, level } = site(s, -36 - (i % 3))
    const color = roofs[i % roofs.length]
    b.box(p(0, 1.56, 0), 2.52, 2.48, 6.7, pale, angle)
    b.box(p(0, 0.29, 0), 2.27, 0.25, 6.49, ink, angle)
    b.box(p(0, 2.77, 0.14), 2.3, 0.18, 6.23, steel, angle)
    b.box(p(0, 2.94, -0.5), 1.1, 0.23, 1.35, pale, angle)
    b.box(p(0, 1.14, 3.65), 2.41, 1.65, 0.91, '#dbdfda', angle)
    b.box(p(0, 1.86, 3.48), 2.32, 1.03, 0.89, ink, angle)
    b.box(p(1.27, 1.08, 0), 0.036, 0.18, 6.59, color, angle)
    b.box(p(1.28, 1.44, -0.34), 0.049, 1.95, 0.87, '#8f9a9d', angle)
    b.box(p(1.31, 1.49, -0.34), 0.034, 1.77, 0.75, pale, angle)
    for (const f of [-2, 1.7]) {
      b.box(p(1.28, 1.86, f), 0.054, 0.77, 1.51, '#314250', angle)
      const [x, , z] = p(1.29, 0, f)
      const h = groundAt(x, z) - level + 0.38
      const rim = (j: number, r: number) =>
        p(1.31, h + r * Math.sin((j * Math.PI) / 4), f + r * Math.cos((j * Math.PI) / 4))
      for (let j = 0; j < 8; j++) {
        b.quad(rim(j, 0.42), rim(j + 1, 0.42), rim(j + 1, 0.23), rim(j, 0.23), ink)
        b.quad(rim(j, 0.23), rim(j + 1, 0.23), rim(j, 0), rim(j, 0), steel)
      }
    }
    if (i % 3 === 1) continue
    const tent = site(s, -21.4).p
    const peak = tent(0, 3.85, 0)
    const square = [
      [-2, -2],
      [2, -2],
      [2, 2],
      [-2, 2],
    ]
    for (const [j, [d, f]] of square.entries()) {
      const [x, z] = square[(j + 1) % 4]
      const a = tent(d, 2.84, f),
        c = tent(x, 2.84, z)
      b.beam(tent(d, -1, f), a, 0.067, steel)
      b.quad(a, c, peak, peak, lit(color, 1.08 - 0.095 * j))
      b.quad(tent(d, 2.48, f), tent(x, 2.48, z), c, a, lit(color, 0.82))
    }
  }
  flush('Brünnchen')

  // Road overpass on the Döttinger Höhe and the slimmer timing bridge
  // further down the straight. Seat each abutment on its own hillside.
  for (const s of [17883, 18057]) {
    const road = s === 17883
    const { p, angle, level } = site(s)
    const h = sample(s).height - level + 6.1
    const span = road ? 18.5 : 12.2
    const depth = road ? 7.8 : 1.8
    const top = road ? 1.19 : 0.45
    for (const side of [-1, 1]) {
      const x = side * (road ? 13.8 : 11.4)
      const [wx, , wz] = p(x, 0, 0)
      const bottom = Math.min(h - 1, groundAt(wx, wz) - level - 2.2)
      b.box(
        p(x, (bottom + h) / 2, 0),
        road ? 3.6 : 0.66,
        h - bottom,
        depth,
        road ? '#969b94' : steel,
        angle,
      )
      const z = side * (depth / 2 + 0.04)
      const face = z + side * 0.18
      label(road ? 2 : 3, p(side * 10.7, h, face), p(-side * 10.7, h, face), 1.85)
      b.beam(p(-span, h + top + 1.03, z), p(span, h + top + 1.03, z), 0.1, steel)
      for (let x = -span; x < span; x += 1.6)
        b.beam(p(x, h + top, z), p(x, h + top + 1.03, z), 0.078, steel)
    }
    b.box(p(0, h + top / 2, 0), span * 2, top, depth, road ? '#a6a9a6' : '#25598c', angle)
    b.box(p(0, h + top, 0), span * 2 + 0.08, 0.13, depth + 0.09, pale, angle)
    if (road) {
      for (const side of [-1, 1]) {
        // Retaining walls merge the crossing road into the embankments.
        for (let i = 0; i < 8; i++) {
          const wing = (n: number, z: number, y = 0) =>
            p(side * (16 + n * 5), h + top - (n / 8) ** 1.3 * 13 + y, z)
          for (const edge of [-1, 1]) {
            const z = edge * 3.9
            b.quad(wing(i, z, -17), wing(i + 1, z, -17), wing(i + 1, z), wing(i, z), '#8a8b81')
            b.beam(wing(i, z, 0.69), wing(i + 1, z, 0.69), 0.21, steel)
            b.beam(wing(i, z), wing(i, z, 0.69), 0.12, steel)
            const foot = (n: number) => {
              const v = wing(n, z + edge * 12)
              v[1] = groundAt(v[0], v[2]) - 0.45
              return v
            }
            b.quad(wing(i, z, -0.47), wing(i + 1, z, -0.47), foot(i + 1), foot(i), '#638142')
          }
          b.quad(wing(i, 3.9), wing(i + 1, 3.9), wing(i + 1, -3.9), wing(i, -3.9), '#606565')
        }
      }
    }
    flush('scenery-bridge')
  }

  // Low industrial sheds on the village side of the long straight. Keep
  // their batches small enough for the two cameras to cull independently.
  for (let i = 0; i < 13; i++) {
    const { p, angle } = site(18157 + 44 * i, -(64 + Math.sin(i * 2.1) * 8))
    const h = 6 + (i % 3) * 1.4
    const width = 22 + (i % 4) * 3
    b.box(p(0, (h - 9) / 2, 0), width, h + 9, 30, i % 3 ? '#bbc2c3' : '#7a8890', angle)
    b.box(p(0, h, 0), width + 0.42, 0.6, 30.42, pale, angle)
    b.box(p(width / 2, h - 1.3, 0), 0.15, 1, 28, ink, angle)
    for (let j = -1; j < 2; j++) b.box(p(width / 2, h - 4, 7 * j), 0.14, 3.5, 5, '#53626a', angle)
    if (i % 4 === 3 || i === 12) flush('Döttinger Höhe')
  }
}
