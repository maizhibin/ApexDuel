import * as THREE from 'three'
import { copyLivery, type Livery, numberText, type Paint, paints, sameLivery } from '../game/livery.ts'
import { paintTexture } from './graphics.ts'

const width = 512
const height = 768
const pixelsPerMetre = 150
const ink = '#0b1020'
const white = '#fcfcff'
// Near-black and near-white inks keep number boards legible even for a custom
// accent as dark as carbon. Use the linear colour, not an average of sRGB bytes.
export function lightPaint(hex: string) {
  const { r, g, b } = new THREE.Color(hex)
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.19
}
export const lettering = (hex: string) => (lightPaint(hex) ? ink : white)
export const darkLettering = (palette: Paint) =>
  palette.custom ? lightPaint(palette.color) : palette === paints[2] || palette === paints[6]

// Plain paint keeps the shell free of graphics. Custom trim can still pick
// out the mirrors, window banner and wing lip.
export const trimColor = (palette: Paint, pattern: number) =>
  pattern === 5 && !palette.custom ? palette.color : palette.accent

type Draw = (ctx: CanvasRenderingContext2D, livery: Livery) => void

// The garage owns at most one editable car. Redraw its canvas maps and tints in
// place. No new texture, material or geometry is allocated while dragging a dial.
function layers(initial: Livery) {
  const livery = copyLivery(initial)
  const changes: ((colors: boolean, digits: boolean) => void)[] = []
  function texture(w: number, h: number, draw: Draw, layer: 'colors' | 'digits' | 'both' = 'both') {
    function render(ctx: CanvasRenderingContext2D) {
      ctx.save()
      ctx.clearRect(0, 0, w, h)
      draw(ctx, livery)
      ctx.restore()
    }
    const map = paintTexture(w, h, render)
    changes.push((colors, digits) => {
      if ((layer === 'colors' && !colors) || (layer === 'digits' && !digits)) return
      const ctx = map.image.getContext('2d')
      if (ctx) render(ctx)
      map.needsUpdate = true
    })
    return map
  }
  function tint<T extends THREE.MeshStandardMaterial>(material: T, color: (palette: Paint) => string) {
    material.color.set(color(livery.palette))
    changes.push((colors) => {
      if (colors) material.color.set(color(livery.palette))
    })
    return material
  }
  function repaint(next: Livery) {
    // Templates also change the decal geometry and UV layout.
    if (livery.pattern !== next.pattern) return false
    if (sameLivery(livery, next)) return true
    const colors =
      livery.paint !== next.paint ||
      livery.palette.color !== next.palette.color ||
      livery.palette.accent !== next.palette.accent
    const digits = livery.raceNumber !== next.raceNumber
    Object.assign(livery, copyLivery(next))
    for (const change of changes) change(colors, digits)
    return true
  }
  return { livery, tint, texture, repaint }
}

// Draw in metres, with the nose towards the top. One texture is shared by all
// the painted panels of a car, including the roof and both door skins.
function wrap({ texture }: ReturnType<typeof layers>, formula: boolean) {
  return texture(
    width,
    height,
    (ctx, { palette, pattern }) => {
      ctx.fillStyle = palette.color
      ctx.fillRect(0, 0, width, height)
      ctx.translate(width / 2, height / 2)
      ctx.scale(pixelsPerMetre, pixelsPerMetre)
      const dark =
        palette === paints[7] ||
        (palette.custom && new THREE.Color(palette.color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.026)
          ? '#495264'
          : ink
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
          for (let j = -rows + (i % 2); j < rows; j += 2)
            ctx.fillRect(x + i * size, j * size, size, size)
      }
      if (pattern === 2) {
        ctx.transform(1, 0, -0.62, 1, 0, 0)
        // Offset parallel slashes: a dark main panel and two pinstripes.
        const w = formula ? 0.297 : 0.461
        for (const start of formula ? [-1.2, -0.093, 1.014] : [-1.74, -0.1, 1.54]) {
          stripe(start, w, dark)
          const accentWidth = palette.custom ? 0.125 : 0.076
          stripe(start + w - 0.001, accentWidth, palette.accent)
          stripe(start + w + accentWidth + 0.026, 0.019, white)
        }
        return
      }
      if (pattern === 3) {
        const cell = formula ? 0.073 : 0.157
        band(formula ? -cell : 0.044, cell, formula ? 3 : 4)
        if (!formula) stripe(-0.057, palette.custom ? 0.067 : 0.032, palette.accent)
      }
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.scale(side, 1)
        if (pattern === 1) {
          const span = formula ? 0.071 : 0.19
          const fill = palette.custom ? palette.accent : contrast
          stripe(span * 0.16, span, fill)
          stripe(span * 1.28, span * 0.096, contrast)
          const sill = formula ? 0.674 : 1.289
          for (const offset of [0, 0.09]) stripe(sill + offset, 0.058, fill)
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
    },
    'colors',
  )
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

// Use the same base coat and lacquer for the main panels and accent paint.
export function lacquer(cabin = false) {
  return new THREE.MeshPhysicalMaterial({
    roughness: 0.224,
    metalness: 0.42,
    envMapIntensity: cabin ? 0.68 : 0.77,
    clearcoat: cabin ? 0.82 : 0.94,
    clearcoatRoughness: 0.074,
  })
}

export function bodyPaint(style: Livery, formula: boolean, cabin = false) {
  const finish = layers(style)
  const { palette, pattern } = finish.livery
  const map = pattern > 0 && pattern < 5 ? wrap(finish, formula) : null
  const paint = lacquer(cabin)
  paint.color.set(map ? '#fff' : palette.color)
  paint.map = map
  if (map) wrapped.set(paint, { formula, cabin })
  else finish.tint(paint, (color) => color.color)
  return { ...finish, paint, pattern }
}

// The rear face of the aerofoil stays visible even from a low chase camera.
export function wingGraphic(text: string, { texture }: ReturnType<typeof bodyPaint>) {
  return texture(1024, 128, (ctx, { palette, pattern, raceNumber }) => {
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
          ctx.fillStyle = palette.custom ? palette.accent : darkLettering(palette) ? ink : white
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
    ctx.fillText(text, 490, 103, 500)
    // A high-contrast timing plate on the trailing face is readable in chase
    // view. Keep it upright and narrow to compensate for the wide wing UVs.
    ctx.transform(1, 0, -0.27, 1, 27, 0)
    ctx.fillStyle = ink
    ctx.fillRect(797, 0, 170, 128)
    ctx.fillStyle = white
    ctx.fillRect(806, 0, 133, 128)
    ctx.fillStyle = pattern === 5 ? white : palette.accent
    ctx.fillRect(945, 0, 13, 128)
    ctx.fillStyle = ink
    ctx.letterSpacing = '-1px'
    ctx.font = '900 130px Barlow, sans-serif'
    ctx.fillText(numberText(raceNumber), 872, 110, 108)
  })
}
