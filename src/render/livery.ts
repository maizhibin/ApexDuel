import * as THREE from 'three'
import { type Paint, paintFor, paints, patternFor } from '../game/livery.ts'
import { paintTexture } from './graphics.ts'

const width = 512
const height = 768
const pixelsPerMetre = 150
const ink = '#0b1020'
const white = '#fcfcff'
export const darkLettering = (palette: Paint) => palette === paints[2] || palette === paints[6]

// Draw in metres, with the nose towards the top. One texture is shared by all
// the painted panels of a car, including the roof and both door skins.
function wrap(palette: Paint, pattern: number, formula: boolean) {
  return paintTexture(width, height, (ctx) => {
    ctx.fillStyle = palette.color
    ctx.fillRect(0, 0, width, height)
    ctx.translate(width / 2, height / 2)
    ctx.scale(pixelsPerMetre, pixelsPerMetre)
    const dark = palette === paints[7] ? '#7f8c9e' : ink
    const contrast = darkLettering(palette) ? ink : white
    const stripe = (x: number, w: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(x, -3, w, 6)
    }
    const band = (x: number, size: number, columns: number) => {
      stripe(x - 0.018, size * columns + 0.036, ink)
      stripe(x, size * columns, white)
      ctx.fillStyle = ink
      const rows = Math.ceil(2.6 / size)
      for (let i = 0; i < columns; i++)
        for (let j = -rows + (i % 2); j < rows; j += 2) ctx.fillRect(x + i * size, j * size, size, size)
    }
    if (pattern === 2) {
      ctx.transform(1, 0, -0.62, 1, 0, 0)
      // Offset parallel slashes: a dark main panel and two pinstripes.
      const w = formula ? 0.297 : 0.461
      for (const start of formula ? [-1.2, -0.093, 1.014] : [-1.74, -0.1, 1.54]) {
        stripe(start, w, dark)
        stripe(start + w - 0.001, 0.076, palette.accent)
        stripe(start + w + 0.102, 0.019, white)
      }
      return
    }
    if (pattern === 3) {
      const cell = formula ? 0.073 : 0.157
      band(formula ? -cell : 0.044, cell, formula ? 3 : 4)
      if (!formula) stripe(-0.036, 0.032, palette.accent)
    }
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      if (pattern === 1) {
        const span = formula ? 0.071 : 0.19
        stripe(span * 0.16, span, contrast)
        stripe(span * 1.28, span * 0.096, contrast)
        const sill = formula ? 0.674 : 1.289
        for (const offset of [0, 0.09]) stripe(sill + offset, 0.058, contrast)
      } else if (pattern === 3) {
        band(formula ? 0.568 : 1.04, formula ? 0.087 : 0.142, 3)
      } else if (pattern === 4) {
        if (formula) ctx.scale(0.57, 1)
        const bolt = (x: number, z: number) => {
          ctx.beginPath()
          ctx.moveTo(x, z)
          ctx.lineTo(x + 0.72, z + 1.14)
          ctx.lineTo(x + 0.425, z + 1.025)
          ctx.lineTo(x + 0.91, z + 2.62)
          ctx.lineTo(x + 0.084, z + 0.596)
          ctx.lineTo(x + 0.391, z + 0.757)
          ctx.closePath()
          ctx.lineJoin = 'round'
          ctx.strokeStyle = ink
          ctx.lineWidth = 0.086
          ctx.stroke()
          ctx.strokeStyle = white
          ctx.lineWidth = 0.033
          ctx.stroke()
          ctx.fillStyle = palette.accent
          ctx.fill()
        }
        bolt(0.018, -2.48)
        bolt(0.075, -0.344)
        bolt(0.742, -1.516)
        bolt(0.879, -0.005)
      }
      ctx.restore()
    }
  })
}

// Register only the materials that need planar UV projection. The projection
// runs once during the geometry merge, without extra meshes or per-frame work.
const wrapped = new WeakMap<THREE.Material, { formula: boolean; cabin: boolean }>()
export function projectWrap(material: THREE.Material, geometry: THREE.BufferGeometry) {
  const settings = wrapped.get(material)
  if (!settings) return
  const { formula, cabin } = settings
  const positions = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  const rise = formula && cabin ? 0.858 : 0
  const depth = formula && cabin ? 0.368 : 0
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const y = positions.getY(i) + rise
    const z = positions.getZ(i) + depth
    // As the outer fender rolls over into the doors, unfold its flanks too.
    const side = Math.max(0, Math.min(1, (Math.abs(x) - 0.55) * 3.85))
    const fold = Math.max(0, (formula ? 0.5 : 0.8) - y)
    const align = formula ? 0 : (0.944 - Math.abs(x)) * Math.min(1, fold * 4.6)
    const lateral = x + Math.sign(x) * side * (fold + align)
    uv.setXY(i, 0.5 + (lateral * pixelsPerMetre) / width, 0.5 - (z * pixelsPerMetre) / height)
  }
}

export function bodyPaint(
  id: number,
  formula: boolean,
  paintIndex?: number,
  patternIndex?: number,
  cabin = false,
) {
  const palette = paints[paintFor(id, paintIndex)]
  const pattern = patternFor(id, patternIndex)
  const map = pattern > 0 && pattern < 5 ? wrap(palette, pattern, formula) : null
  const paint = new THREE.MeshPhysicalMaterial({
    color: map ? '#fff' : palette.color,
    map,
    roughness: 0.265,
    metalness: 0.51,
    envMapIntensity: cabin ? 0.68 : 0.7,
    clearcoat: cabin ? 0.82 : 0.93,
    clearcoatRoughness: 0.096,
  })
  if (map) wrapped.set(paint, { formula, cabin })
  return { paint, palette, pattern }
}

// The rear face of the aerofoil stays visible even from a low chase camera.
export function wingGraphic(text: string, { palette, pattern }: ReturnType<typeof bodyPaint>) {
  return paintTexture(1024, 128, (ctx) => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 1024, 128)
    if (pattern !== 5)
      for (const side of [-1, 1]) {
        ctx.save()
        if (side === -1) {
          ctx.translate(1024, 0)
          ctx.scale(-1, 1)
        }
        ctx.fillStyle = palette.color
        ctx.fillRect(0, 0, 183, 128)
        if (pattern === 3) {
          for (let i = 0; i < 4; i++)
            for (let j = 0; j < 4; j++) {
              ctx.fillStyle = (i + j) % 2 === 0 ? white : ink
              ctx.fillRect(54 + i * 32, j * 32, 32, 32)
            }
        } else if (pattern === 4) {
          ctx.beginPath()
          ctx.moveTo(16, 7)
          ctx.lineTo(144, 69)
          ctx.lineTo(122, 31)
          ctx.lineTo(244, 118)
          ctx.lineTo(125, 75)
          ctx.lineTo(144, 105)
          ctx.closePath()
          ctx.strokeStyle = ink
          ctx.lineWidth = 14
          ctx.stroke()
          ctx.strokeStyle = white
          ctx.lineWidth = 6
          ctx.stroke()
          ctx.fillStyle = palette.accent
          ctx.fill()
        } else if (pattern === 1) {
          ctx.fillStyle = darkLettering(palette) ? ink : white
          for (const x of [51, 99]) ctx.fillRect(x, 0, 34, 128)
        } else {
          ctx.transform(1, 0, -0.47, 1, 0, 0)
          ctx.fillStyle = ink
          ctx.fillRect(191, 0, 60, 128)
          ctx.fillStyle = palette.accent
          ctx.fillRect(196, 0, pattern === 2 ? 38 : 16, 128)
          ctx.fillStyle = white
          ctx.fillRect(244, 0, pattern === 2 ? 6 : 16, 128)
        }
        ctx.restore()
      }
    ctx.textAlign = 'center'
    ctx.fillStyle = white
    ctx.font = 'italic 900 112px Barlow, sans-serif'
    ctx.letterSpacing = '13px'
    ctx.fillText(text, 516, 103, 543)
  })
}
