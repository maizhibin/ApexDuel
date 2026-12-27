import type { Circuit } from '../game/circuit.ts'
import { type Batch, paintTexture, seeded, solid } from './graphics.ts'
import { place } from './road.ts'

// Detail common to the wet, dry and snow shaders goes into the existing
// asphalt. No extra samples or overdraw for worn paint and scattered leaves.
export function cityPaint(ctx: CanvasRenderingContext2D) {
  const rand = seeded(561)
  ctx.fillStyle = '#d5d2c5'
  for (const x of [29, 987]) ctx.fillRect(x, 0, 8, 2048)
  for (const x of [259, 756]) for (let y = 0; y < 2048; y += 512) ctx.fillRect(x, y, 9, 173)
  ctx.fillStyle = '#e3ad44'
  ctx.fillRect(507, 0, 10, 2048)
  // Worn thermoplastic, small repair joints and bitumen seams.
  for (const x of [29, 259, 507, 756, 987]) {
    for (let i = 0; i < 440; i++) {
      ctx.fillStyle = rand() < 0.68 ? '#48423a41' : '#40372c69'
      ctx.fillRect(x + rand() * 12 - 1, rand() * 2048, rand() * 2.7 + 0.65, rand() * 5.4 + 0.6)
    }
  }
  for (let i = 0; i < 11; i++) {
    let x = i % 2 ? rand() * 184 : 1024 - rand() * 159,
      y = 84 + rand() * 1810
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let j = 0; j < 17; j++) {
      x += (rand() - 0.5) * 11 + (i % 2 ? 1 : -1) * rand() * 5
      y += rand() * 8.8
      ctx.lineTo(x, y)
    }
    ctx.lineWidth = 2.7
    ctx.strokeStyle = '#2524283b'
    ctx.stroke()
    ctx.lineWidth = 0.85
    ctx.strokeStyle = '#15151977'
    ctx.stroke()
  }
  for (const edge of [0, 1024]) {
    ctx.save()
    ctx.translate(edge, 0)
    if (edge) ctx.scale(-1, 1)
    const edgeShade = ctx.createLinearGradient(0, 0, 33, 0)
    edgeShade.addColorStop(0, '#1c1512cb')
    edgeShade.addColorStop(0.6, '#433f3230')
    edgeShade.addColorStop(1, '#15151100')
    ctx.fillStyle = edgeShade
    ctx.fillRect(0, 0, 34, 2048)
    const leaves = ['#9f7434', '#b8884b', '#704731', '#b5904a', '#7c722c', '#988572']
    for (let j = 0; j < 139; j++) {
      const x = 2 + rand() ** 3 * (rand() < 0.8 ? 25 : 125),
        y = rand() * 2048
      const radius = 1.7 + rand() * 4.1
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rand() * 6.28)
      ctx.shadowColor = '#251911c5'
      ctx.shadowOffsetX = 1
      ctx.shadowOffsetY = 1
      ctx.fillStyle = leaves[Math.floor(rand() * leaves.length)]
      ctx.beginPath()
      ctx.moveTo(-radius, 0)
      ctx.lineTo(-radius * 0.32, -radius * 0.71)
      ctx.lineTo(0, -radius * 0.27)
      ctx.lineTo(radius, 0)
      ctx.lineTo(0, radius * 0.55)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    const y = edge ? 263 : 1302
    ctx.fillStyle = '#938a77'
    ctx.fillRect(1, y, 25, 53)
    ctx.fillStyle = '#504744'
    ctx.fillRect(2, y + 1, 23, 51)
    for (let j = 3; j < 50; j += 5) {
      ctx.fillStyle = '#231f1d'
      ctx.fillRect(3, y + j, 20, 3)
      ctx.fillStyle = '#877f72'
      ctx.fillRect(3, y + j + 3, 20, 1)
    }
    ctx.restore()
  }
}

// Vary utility cover locations separately from the repeating road tile.
export function manholes(c: Circuit) {
  const cover = solid(
    paintTexture(192, 192, (ctx) => {
      ctx.translate(96, 96)
      for (const [radius, color] of [
        [94, '#332f2e'],
        [91, '#938c82'],
        [86, '#403934'],
        [82, '#665f56'],
      ] as const) {
        ctx.beginPath()
        ctx.arc(0, 0, radius, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
      }
      ctx.clip()
      for (let i = -86; i < 86; i += 13)
        for (let j = -86; j < 86; j += 13) {
          ctx.fillStyle = '#353230'
          ctx.fillRect(i, j, 10, 10)
          ctx.fillStyle = '#877f76'
          ctx.fillRect(i, j, 9, 8)
        }
      ctx.fillStyle = '#504843'
      ctx.fillRect(-41, -20, 82, 40)
      ctx.font = 'bold 30px serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#938e86'
      ctx.fillText('雨 水', 0, 10)
    }),
    { alphaTest: 0.5 },
  )
  cover.name = 'pavement-detail'
  const random = seeded(1216)
  let next = 17
  return (b: Batch, s: number) => {
    if (s < next) return
    next = s + 47 + random() * 109
    const offset = (random() > 0.5 ? 1 : -1) * (random() > 0.47 ? 5.02 : 2.84)
    const p = c.at(s + 1.5)
    if (p.height > 0.01) return
    const at = (u: number, v: number) => place(p, offset + u * 0.433, 0.011, v * 0.433)
    b.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), '#e0dedd', cover)
  }
}
