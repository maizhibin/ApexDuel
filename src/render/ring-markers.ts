import * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import { batch, paintTexture, seeded, solid } from './graphics.ts'
import { place } from './road.ts'

// Metres along the surveyed centreline from T13. Entry, exit, and
// signed notice distances for each direction (+ right, − left). The sites
// leave space for the existing brake boards, km posts and T13 lights.
const sections = [
  ['Sabine-Schmitz-Kurve', 148, 243, -106, 96],
  ['Hatzenbogen', 260, 713, 96, -90],
  ['Hatzenbach', 713, 1308, -80, 94],
  ['Hocheichen', 1308, 1840, -96, 96],
  ['Quiddelbacher Höhe', 1904, 2241, -96, 96],
  ['Flugplatz', 2241, 2640, 96, -94],
  ['Schwedenkreuz', 3370, 3695, -100, 96],
  ['Aremberg', 3695, 4080, 96, -96],
  ['Fuchsröhre', 4080, 4947, 96, 96],
  ['Adenauer Forst', 4947, 5450, -100, 96],
  ['Metzgesfeld', 5450, 6159, -96, 96],
  ['Kallenhard', 6159, 6677, -96, -96],
  ['Dreifach-Rechts', 6864, 7205, 96, 96],
  ['Wehrseifen', 7205, 7602, 96, -96],
  ['Breidscheid', 7602, 8097, -96, -96],
  ['Ex-Mühle', 8097, 8497, 80, 96],
  ['Lauda-Links', 8497, 8857, -96, 96],
  ['Bergwerk', 8857, 9261, 106, -96],
  ['Kesselchen', 9931, 10719, -96, 96],
  ['Mutkurve', 10719, 11099, -114, -96],
  ['Klostertal', 11099, 11450, -82, 96],
  ['Steilstrecke', 11450, 11984, 96, -96],
  ['Karussell', 11984, 12137, -96, 96],
  ['Hohe Acht', 12520, 13260, 96, 96],
  ['Wippermann', 13416, 13732, 96, 84],
  ['Eschbach', 13732, 14157, -108, 96],
  ['Brünnchen', 14157, 14647, 96, -96],
  ['Pflanzgarten', 14832, 15597, 96, 104],
  ['Stefan-Bellof-S', 15862, 16297, 98, -108],
  ['Schwalbenschwanz', 16297, 16789, -96, 92],
  ['Kleines Karussell', 16932, 17057, -86, 96],
  ['Galgenkopf', 17170, 17862, 96, 96],
  ['Döttinger Höhe', 17862, 19695, -96, -96],
  ['Tiergarten', 19989, 20323, 96, -82],
  ['Hohenrain', 20323, 20711, 94, 74],
] as const

// Keep the kilometre posts exactly on their marks. Switch the side of the
// road where necessary to keep a clear approach to each distance board.
const forwardSides = [-1, 1, -1, -1, 1, -1, 1, -1, -1, 1, 1, -1, 1, -1, -1, 1, -1, 1, 1, -1]
const reverseSides = [1, 1, -1, 1, 1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, 1, 1, 1, 1, 1]

// Freehand chalk near the edge of the road, underneath the racing line.
const sketches = [
  'M16 36 L40 60 60 20 85 58 116 30 101 87 29 96 Z M37 109 L98 101',
  'M20 48 Q21 16 48 24 Q74 33 19 91 L58 83 M65 31 L111 21 Q88 48 79 96 M25 107 L106 96',
  'M12 96 L42 41 59 58 80 21 116 94 Z M55 77 L68 88 M65 48 L83 62 94 50 M13 109 L91 108',
  'M19 110 Q32 63 38 15 M38 21 C70 8 77 43 114 24 L102 76 Q68 86 30 65 M35 40 Q73 62 108 50 M65 26 L57 64 M90 34 L82 74',
  'M63 105 C57 82 1 76 17 38 Q34 5 64 42 Q91 0 112 35 C128 67 76 88 63 105 Z M35 39 L29 54',
  'M17 50 L54 45 65 11 75 46 113 43 83 69 94 107 64 85 30 107 44 70 Z M17 83 L10 93 M94 22 L102 12',
  'M29 63 C24 21 91 15 98 59 C104 98 39 116 29 63 Z M48 57 L49 52 M75 53 L76 48 M46 72 Q66 92 84 67 M20 44 L8 39 M37 24 L32 14 M79 15 L83 7 M98 29 L111 21 M109 60 L121 60 M92 96 L103 109 M56 108 L55 121 M17 80 L7 86',
  'M12 45 L48 53 64 27 79 54 117 40 92 70 78 67 64 101 48 70 37 76 Z M28 84 L43 82 M84 79 L101 79',
]

type Tile = [x: number, y: number, w: number, h: number]
const atlasHeight = 2048
const titleTile = (i: number): Tile => [(i % 2) * 512, Math.floor(i / 2) * 90, 512, 90]
const kmTile = (i: number): Tile => [(i % 10) * 100, 1640 + Math.floor(i / 10) * 128, 100, 128]
const chalkTile = (i: number): Tile => [128 * i, 1920, 128, 128]
// Use the spare half-row beside Hohenrain for original fan lettering.
const slogans = ['24h', 'EIFEL', 'RING']
const wordTile = (i: number): Tile => [512 + i * 170, titleTile(sections.length - 1)[1], 170, 90]

// A miniature of the actual road ahead, rotated so the driver enters from
// the bottom. Walking the reversed samples also reverses the diagram.
function diagram(ctx: CanvasRenderingContext2D, circuit: Circuit, start: number, span: number) {
  const origin = circuit.at(start - 24)
  const points = Array.from({ length: 41 }, (_, i) => {
    const p = circuit.at(start - 24 + ((span + 48) * i) / 40)
    const dx = p.x - origin.x
    const dz = p.z - origin.z
    return [-dx * origin.tz + dz * origin.tx, -dx * origin.tx - dz * origin.tz]
  })
  const x = points.map((p) => p[0])
  const y = points.map((p) => p[1])
  const w = Math.max(...x) - Math.min(...x)
  const h = Math.max(...y) - Math.min(...y)
  const scale = 65 / Math.max(w, h)
  const x0 = 47 - (Math.min(...x) + w / 2) * scale
  const y0 = 45 - (Math.min(...y) + h / 2) * scale
  ctx.beginPath()
  for (const [a, b] of points) ctx.lineTo(x0 + a * scale, y0 + b * scale)
  ctx.strokeStyle = '#142636'
  ctx.lineWidth = 8
  ctx.stroke()
  ctx.fillStyle = '#ef3736'
  ctx.beginPath()
  ctx.arc(x0, y0, 7, 0, 2 * Math.PI)
  ctx.fill()
}

// Make a small grain mask directly. Reading back the finished atlas would
// synchronise the graphics queue while the circuit is still loading.
function chalkStroke(ctx: CanvasRenderingContext2D) {
  const paper = document.createElement('canvas')
  paper.width = paper.height = 64
  const dust = paper.getContext('2d')
  if (!dust) return '#fff'
  const rand = seeded(37)
  const image = dust.createImageData(64, 64)
  image.data.fill(255)
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = rand() < 0.11 ? 0 : 135 + rand() * 120
  dust.putImageData(image, 0, 0)
  return ctx.createPattern(paper, 'repeat') ?? '#fff'
}

function atlas(circuit: Circuit) {
  return paintTexture(1024, atlasHeight, (ctx) => {
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.textAlign = 'center'
    sections.forEach(([title, entry, exit], i) => {
      const [x, y, w, h] = titleTile(i)
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = '#073735'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#ffcf32'
      ctx.fillRect(0, 0, 94, h)
      ctx.fillStyle = '#f7fff8'
      ctx.font = 'italic 900 63px Barlow, sans-serif'
      ctx.fillText(title, 303, 66, 386)
      diagram(ctx, circuit, circuit.reversed ? circuit.length - exit : entry, exit - entry)
      ctx.restore()
    })
    for (let i = 0; i < 20; i++) {
      const [x, y, w, h] = kmTile(i)
      ctx.fillStyle = '#063148'
      ctx.fillRect(x, y, w, h)
      ctx.fillStyle = '#9aecd3'
      ctx.font = 'italic 900 37px Barlow, sans-serif'
      ctx.fillText('km', x + 50, y + 42)
      ctx.fillStyle = '#fff'
      ctx.font = 'italic 900 79px Barlow, sans-serif'
      ctx.fillText(String(i + 1), x + 48, y + 108, 79)
    }
    ctx.strokeStyle = chalkStroke(ctx)
    ctx.lineWidth = 3
    ctx.font = 'italic 900 74px Barlow, sans-serif'
    slogans.forEach((text, i) => {
      const [x, y] = wordTile(i)
      ctx.save()
      ctx.translate(x + 85, y + 44)
      ctx.rotate(i === 1 ? -0.062 : 0.04)
      ctx.strokeText(text, 0, 24, 146)
      ctx.restore()
    })
    ctx.lineWidth = 7
    sketches.forEach((path, i) => {
      ctx.save()
      ctx.translate(chalkTile(i)[0], chalkTile(i)[1])
      ctx.stroke(new Path2D(path))
      ctx.restore()
    })
  })
}

export function ringMarkers(parent: THREE.Group, circuit: Circuit) {
  if (circuit.series !== 'ring') return
  const map = atlas(circuit)
  const metal = solid()
  const sign = solid(map, { side: THREE.FrontSide })
  const chalk = solid(map, {
    side: THREE.FrontSide,
    transparent: true,
    opacity: 0.77,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -0.4,
    polygonOffsetUnits: -1,
  })
  // Group by distance so the camera can cull whole sections of the forest.
  const chunks: ReturnType<typeof batch>[] = []
  const chunk = (s: number) => (chunks[Math.floor(s / 360)] ??= batch(metal))
  function mount(distance: number, side: number, tile: Tile, corner: boolean) {
    const pt = circuit.at(distance)
    const b = chunk(distance)
    const w = corner ? 4.82 : 1.36
    const h = corner ? 1.02 : 1.74
    const highFence = side * pt.bend < -0.004 || Math.min(distance, circuit.length - distance) < 54
    const y = highFence ? 5.22 : 3.04
    const wall = circuit.vergeAt(distance, side).wall
    const center = side * (wall + (corner ? -0.35 : 0.31))
    const post = side * (wall + 0.43)
    const point = (x: number, up: number) => place(pt, center + x, y + up)
    b.box(place(pt, post, (y + h) / 2, 0.16), 0.16, y + h, 0.16, '#8c979e')
    b.box(
      place(pt, center, y + h / 2, 0.09),
      w + 0.1,
      h + 0.1,
      0.13,
      '#475868',
      Math.atan2(pt.tx, -pt.tz),
    )
    if (corner)
      b.beam(
        place(pt, post, y - 1, 0.18),
        place(pt, center - side * 2.02, y + 0.23, 0.18),
        0.11,
        '#697887',
      )
    const [x, top, width, height] = tile
    b.quad(
      point(-w / 2, 0),
      point(w / 2, 0),
      point(w / 2, h),
      point(-w / 2, h),
      '#ffffff',
      sign,
      (x + 4) / 1024,
      1 - (top + height - 4) / atlasHeight,
      (x + width - 4) / 1024,
      1 - (top + 4) / atlasHeight,
    )
  }
  const sides = circuit.reversed ? reverseSides : forwardSides
  for (const [i, side] of sides.entries()) mount((i + 1) * 1000, side, kmTile(i), false)

  // Lettering stays on the same piece of asphalt when driving in reverse.
  function drawing(s: number, side: number, index: number, length: number, word = false) {
    const dir = circuit.reversed ? -1 : 1
    const b = chunk(dir < 0 ? circuit.length - s : s)
    const [x, y, w, h] = word ? wordTile(index % slogans.length) : chalkTile(index % sketches.length)
    const color = ['#f9efe0', '#f9ce69', '#c2deff', '#fff7e4', '#ff9f91', '#f4f4ec', '#f7ede4'][
      index % 7
    ]
    const segments = Math.ceil(length / 1.2)
    const point = (edge: number, i: number) => {
      const p = circuit.at(dir * (s + (length * i) / segments))
      const center = word ? side * 0.7 : side * ((p.halfWidth ?? 4.5) - 1.45)
      const drift = (i / segments - 0.5) * (index % 2 ? -0.29 : 0.29)
      return place(p, dir * (center + edge * (word ? 2.68 : 0.96) + drift), 0.016)
    }
    for (let i = 0; i < segments; i++)
      b.quad(
        point(-1, i),
        point(1, i),
        point(1, i + 1),
        point(-1, i + 1),
        color,
        chalk,
        (x + 3) / 1024,
        1 - (y + h - 3 - ((h - 6) * i) / segments) / atlasHeight,
        (x + w - 3) / 1024,
        1 - (y + h - 3 - ((h - 6) * (i + 1)) / segments) / atlasHeight,
      )
  }
  sections.forEach(([, entry, exit, front, back], i) => {
    const start = circuit.reversed ? circuit.length - exit : entry
    const lead = circuit.reversed ? back : front
    const side = Math.sign(lead)
    const s = start - Math.abs(lead)
    mount(s, side, titleTile(i), true)
    const marker = entry - Math.abs(front)
    drawing(marker - 15, -Math.sign(front), 3 * i, 6.3)
    drawing(marker + 4, Math.sign(front), 3 * i + 1, 5.4)
  })
  // Clusters by the viewing banks, with space between marks so the road
  // surface, kerb and braking cues are still easy to read at speed.
  const rand = seeded(912)
  for (const [first, last] of [
    [785, 938],
    [1320, 1400],
    [3860, 3920],
    [5010, 5195],
    [7310, 7455],
    [7960, 8085],
    [11916, 11976],
    [12156, 12220],
    [14162, 14350],
    [14425, 14542],
    [15045, 15176],
    [15656, 15774],
    [16900, 16940],
    [17518, 17611],
    [20440, 20540],
  ]) {
    for (let s = first; s < last; s += 10 + rand() * 13) {
      const side = rand() < 0.5 ? -1 : 1
      const index = Math.floor(rand() * 99)
      drawing(s, side, index, 3.2 + rand() * 4)
      if (rand() < 0.38) drawing(s + 6, -side, index + 1, 3.1 + rand() * 1.8, true)
      else drawing(s + rand() * 5, -side, index + 2, 4.2 + rand() * 3)
    }
  }
  for (const b of chunks) b?.addTo(parent)
}
