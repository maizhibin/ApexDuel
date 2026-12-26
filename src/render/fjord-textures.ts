import { paintTexture, seeded, solid, tile } from './graphics.ts'

// Draw once at load time. Two crossed cards per spruce keep even dense
// banks of evergreens inexpensive on split screens and in reflection views.
export function frostPines() {
  const rand = seeded(7041)
  const map = paintTexture(768, 512, (ctx) => {
    ctx.lineCap = 'round'
    const stroke = (x: number, y: number, x1: number, y1: number, w: number, color: string) => {
      ctx.lineWidth = w
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x1, y1)
      ctx.stroke()
    }
    for (let i = 0; i < 3; i++) {
      const cx = 128 + i * 256
      stroke(cx, 511, cx, 136, 9, '#483831')
      stroke(cx, 156, cx, 4, 3, '#2e3b42')
      for (let level = 29; level >= 0; level--) {
        const root = 9 + level * (13.3 - i * 0.67) + 6 * rand()
        for (const side of [-1, 1]) {
          const length = (6 + level * 3.48) * (0.65 + rand() * 0.35)
          const endY = root + length * (0.31 + 0.21 * rand())
          const endX = cx + side * length
          const snow = rand()
          const needles = rand() < 0.52 ? '#152f39' : '#264550'
          const frost = snow < 0.37 ? '#7695a6' : snow < 0.74 ? '#b1cad5' : '#e0eff6'
          stroke(cx, root, endX, endY, level * 0.23 + 2, needles)
          for (let j = 0; j < 13; j++) {
            const f = j / 12
            const x = cx + (endX - cx) * f
            const y = root + (endY - root) * f + (rand() - 0.5) * 5
            const size = (0.45 + rand() * 0.73) * (3 + 0.37 * length) * (1 - 0.66 * f)
            stroke(x, y, x + side * size * 0.7, y + size, 1.5 + size * 0.46, needles)
            stroke(x, y - 1, x + side * size * 0.78, y + size * 0.53, 1.5 + size * 0.31, frost)
            if (rand() < 0.45)
              stroke(x, y - 1, x + side * size * 0.51, y - size * 0.22, 1.2 + size * 0.27, '#f2faff')
          }
        }
      }
    }
  })
  const m = solid(map, { alphaTest: 0.42 })
  m.name = 'canopy'
  return m
}

// A six-octave seamless field is shared by the fjord walls and sea ice.
// Compress it along one axis to create veins that follow the rock faces.
export function strata() {
  const n = 256
  const rand = seeded(9627)
  return solid(
    tile(
      paintTexture(n, n, (ctx) => {
        const pixels = ctx.createImageData(n, n)
        const field = new Float32Array(n * n)
        for (let scale = 4; scale <= 128; scale *= 2) {
          const values = Array.from({ length: scale * scale }, () => rand() - 0.5)
          const at = (x: number, y: number) => values[(x % scale) + (y % scale) * scale]
          const gain = 50 / (scale / 4) ** 0.35
          for (let row = 0; row < n; row++) {
            const y = (row * scale) / n
            const j = Math.floor(y)
            const v = y - j
            for (let col = 0; col < n; col++) {
              const x = (col * scale) / n
              const i = Math.floor(x)
              const u = x - i
              const a = at(i, j) * (1 - u) + at(i + 1, j) * u
              const b = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u
              field[col + row * n] += gain * (a * (1 - v) + b * v)
            }
          }
        }
        for (let i = 0; i < n * n; i++) {
          const k = i * 4
          const gray = 233 + field[i] + 8 * rand()
          pixels.data[k] = pixels.data[k + 1] = pixels.data[k + 2] = gray
          pixels.data[k + 3] = 255
        }
        ctx.putImageData(pixels, 0, 0)
      }),
    ),
  )
}
