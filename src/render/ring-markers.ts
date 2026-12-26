import * as THREE from 'three'
import { asphaltEdge, barrier, type Circuit } from '../game/circuit.ts'
import { batch, paintTexture, seeded, solid } from './graphics.ts'
import { place, trackPoint } from './road.ts'

// Metres along the game's rounded centreline from T13. Entry, exit, and
// signed notice distances for each direction (+ right, − left). The sites
// leave space for the existing brake boards, bend chevrons and light poles.
const sections = [
  ['Hatzenbach', 432, 802, 112, -108],
  ['Flugplatz', 2827, 3123, 96, -93],
  ['Schwedenkreuz', 3835, 4178, -113, 83],
  ['Aremberg', 4274, 4428, -92, -85],
  ['Fuchsröhre', 4595, 5199, 93, -92],
  ['Adenauer Forst', 5303, 5571, -93, -132],
  ['Kallenhard', 6691, 6814, 97, -91],
  ['Wehrseifen', 7646, 8101, 93, 99],
  ['Breidscheid', 8413, 8712, 93, 65],
  ['Bergwerk', 9499, 9637, 68, -95],
  ['Klostertal', 11237, 11748, 93, -53],
  ['Karussell', 12353, 12607, -103, 81],
  ['Hohe Acht', 13517, 13647, 95, -90],
  ['Brünnchen', 14628, 15136, -86, 92],
  ['Pflanzgarten', 15463, 15789, 93, -105],
  ['Kleines Karussell', 16712, 16788, -93, 99],
  ['Galgenkopf', 17281, 17815, 77, -102],
  ['Döttinger Höhe', 17823, 19565, 101, 100],
  ['Tiergarten', 19824, 19975, 93, 110],
  ['Hohenrain', 19982, 20273, 98, 130],
] as const

// Keep the kilometre posts exactly on their marks. Switch the side of the
// road where necessary to keep a clear approach to each distance board.
const forwardSides = [1, 1, 1, -1, 1, 1, -1, -1, 1, 1, 1, -1, -1, -1, 1, -1, -1, 1, 1, -1]
const reverseSides = [-1, 1, 1, 1, -1, -1, 1, 1, -1, 1, 1, 1, -1, -1, -1, 1, -1, -1, -1, -1]

// Small freehand stencils, wholly outside the racing-line strip.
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
const titleTile = (i: number): Tile => [(i % 2) * 512, Math.floor(i / 2) * 112, 512, 112]
const kmTile = (i: number): Tile => [(i % 10) * 100, 1120 + Math.floor(i / 10) * 128, 100, 128]
const chalkTile = (i: number): Tile => [128 * i, 1408, 128, 128]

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
  const x0 = 57 - (Math.min(...x) + w / 2) * scale
  const y0 = 56 - (Math.min(...y) + h / 2) * scale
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
  return paintTexture(1024, 1536, (ctx) => {
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.textAlign = 'center'
    sections.forEach(([title, entry, exit], i) => {
      const [x, y, w, h] = titleTile(i)
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = '#073735'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#ffcf32'
      ctx.fillRect(0, 0, 109, h)
      ctx.fillStyle = '#f7fff8'
      ctx.font = 'italic 900 72px Barlow, sans-serif'
      ctx.fillText(title, 308, 78, 365)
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
    const w = corner ? 6.16 : 1.52
    const h = corner ? 1.53 : 1.95
    const highFence = side * pt.bend < -0.004
    const y = highFence ? 5.22 : 3.04
    const center = side * (barrier + (corner ? -0.18 : 0.31))
    const post = side * (barrier + 0.43)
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
        place(pt, center - side * 2.74, y + 0.3, 0.18),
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
      1 - (top + height - 4) / 1536,
      (x + width - 4) / 1024,
      1 - (top + 4) / 1536,
    )
  }
  const sides = circuit.reversed ? reverseSides : forwardSides
  for (const [i, side] of sides.entries()) mount((i + 1) * 1000, side, kmTile(i), false)

  function drawing(s: number, side: number, index: number, length: number) {
    const b = chunk(s)
    const [x, y, w, h] = chalkTile(index % sketches.length)
    const color = ['#f9efe0', '#f9ce69', '#c2deff', '#fff7e4', '#ff9f91'][index % 5]
    const segments = Math.ceil(length / 1.2)
    const point = (edge: number, i: number) =>
      trackPoint(circuit, s + (length * i) / segments, side * (asphaltEdge - 1.53) + edge * 1.17, 0.016)
    for (let i = 0; i < segments; i++)
      b.quad(
        point(-1, i),
        point(1, i),
        point(1, i + 1),
        point(-1, i + 1),
        color,
        chalk,
        (x + 3) / 1024,
        1 - (y + h - 3 - ((h - 6) * i) / segments) / 1536,
        (x + w - 3) / 1024,
        1 - (y + h - 3 - ((h - 6) * (i + 1)) / segments) / 1536,
      )
  }
  sections.forEach(([, entry, exit, front, back], i) => {
    const start = circuit.reversed ? circuit.length - exit : entry
    const lead = circuit.reversed ? back : front
    const side = Math.sign(lead)
    const s = start - Math.abs(lead)
    mount(s, side, titleTile(i), true)
    drawing(s - 15, -side, 3 * i, 6.3)
    drawing(s + 4, side, 3 * i + 1, 5.4)
    if (i % 3 === 1) drawing(s + 18, side, 3 * i + 2, 7.1)
  })
  for (const b of chunks) b?.addTo(parent)
}
