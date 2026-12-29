import * as THREE from 'three'
import type { Livery } from '../game/livery.ts'
import type { Race } from '../game/race.ts'
import type { Model } from '../game/vehicles.ts'
import { paintTexture, seeded, tile, type XYZ } from './graphics.ts'
import { bodyPaint } from './livery.ts'
import { attach, type Material, standard } from './parts.ts'

export const dialAccent: Record<Model, string> = {
  m4: '#51bfff',
  amg: '#19f4d0',
  huracan: '#d3ff46',
  gt3r: '#ffcd36',
  formula: '#ffac39',
  f296: '#ff6250',
  m720: '#ff8a23',
  r8: '#f34564',
  gtr: '#a7d9ff',
  c8: '#ffe453',
  vantage: '#61e5b3',
  mustang: '#648eff',
  rcf: '#b6a5fd',
  lyra: '#ffc672',
  vela: '#89ffcc',
  orion: '#ff962e',
  nova: '#1ee0ff',
}
export const marque: Record<Model, string> = {
  m4: 'BMW M4 GT3',
  amg: 'AMG GT3',
  huracan: 'HURACÁN GT3',
  gt3r: '911 GT3 R',
  formula: 'APEX F01',
  f296: '296 GT3',
  m720: '720S EVO',
  r8: 'R8 LMS',
  gtr: 'GT-R NISMO',
  c8: 'Z06 GT3.R',
  vantage: 'VANTAGE',
  mustang: 'MUSTANG',
  rcf: 'RC F GT3',
  lyra: 'LYRA GT',
  vela: 'VELA GT',
  orion: 'ORION P1',
  nova: 'NOVA P1',
}

export const brand: Record<Model, string> = {
  m4: 'BMW M4',
  amg: 'AMG',
  huracan: 'LAMBORGHINI',
  gt3r: 'PORSCHE',
  formula: 'APEX',
  f296: 'FERRARI',
  m720: 'McLAREN',
  r8: 'AUDI SPORT',
  gtr: 'NISSAN',
  c8: 'CORVETTE',
  vantage: 'ASTON MARTIN',
  mustang: 'FORD',
  rcf: 'LEXUS',
  lyra: 'APEX LYRA',
  vela: 'APEX VELA',
  orion: 'APEX ORION',
  nova: 'APEX NOVA',
}

export function weave() {
  const map = tile(
    paintTexture(256, 256, (ctx) => {
      // Staggered twill, with alternating warp and weft highlights.
      const rand = seeded(9)
      const pixels = ctx.createImageData(256, 256)
      for (let x = 0; x < 256; x++)
        for (let y = 0; y < 256; y++) {
          const i = (x + 256 * y) * 4
          const a = x + y,
            b = x - y + 256
          const warp = (Math.floor(a / 8) + Math.floor(b / 8)) % 4 < 2
          const t = (warp ? a : b) % 8
          const light =
            19 + (warp ? 13 : 4) + Math.sin((Math.PI * t) / 8) * 12 + rand() * 7 + (t % 2) * 3
          pixels.data[i] = light
          pixels.data[i + 1] = light + 2
          pixels.data[i + 2] = light + 6
          pixels.data[i + 3] = 255
        }
      ctx.putImageData(pixels, 0, 0)
    }),
  )
  map.repeat.set(3, 2)
  return map
}

export function trim(model: Model, livery: Livery) {
  const cloth = tile(
    paintTexture(256, 256, (ctx) => {
      const pixels = ctx.createImageData(256, 256)
      const rand = seeded(14)
      for (let i = 0; i < pixels.data.length; i += 4) {
        const v = 193 + Math.round((rand() + rand() - 1) * 58)
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v
        pixels.data[i + 3] = 255
      }
      ctx.putImageData(pixels, 0, 0)
    }),
  )
  cloth.repeat.set(2, 2)
  const soft = (color: string) => standard(color, { map: cloth, roughness: 0.89, envMapIntensity: 0.21 })
  const brushed = (color: string) =>
    standard(color, { roughness: 0.34, metalness: 0.76, envMapIntensity: 0.66 })
  const ink = (color: string) => standard(color, { roughness: 0.45, envMapIntensity: 0.32 })
  const button = (color: string) => {
    const cap = ink(color)
    cap.emissive.copy(cap.color)
    return cap
  }
  const finish = bodyPaint(livery, model === 'formula', true)
  return {
    ...finish,
    carbon: standard('#f4f5fb', {
      map: weave(),
      roughness: 0.39,
      metalness: 0.48,
      envMapIntensity: 0.41,
    }),
    suede: soft('#3c404a'),
    cloth: soft('#22242b'),
    leather: soft('#4b4c53'),
    raceSuit: soft(livery.palette.color),
    palm: soft('#dedfdc'),
    rubber: standard('#090b10', { roughness: 0.76, envMapIntensity: 0.08 }),
    gunmetal: brushed('#30353d'),
    rim: brushed('#797d86'),
    alloy: brushed('#bbc1c6'),
    trim: ink(dialAccent[model]),
    accent: ink(livery.palette.accent),
    red: ink('#ff2018'),
    buttons: {
      red: button('#ff2018'),
      blue: button('#008eff'),
      green: button('#1adc91'),
      yellow: button('#ffbf05'),
    },
    yellow: ink('#ffbf05'),
    white: ink('#f2f3f5'),
    black: ink('#060709'),
    deep: new THREE.MeshBasicMaterial({ color: 0x030407 }),
  }
}
export type Trim = ReturnType<typeof trim>

export function tube(
  g: THREE.Group,
  mat: Material,
  path: XYZ[],
  r: number,
  segments = 10,
  divisions = path.length * 3,
) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)))
  return attach(g, new THREE.TubeGeometry(curve, divisions, r, segments), mat, [0, 0, 0])
}

export function disc(
  g: THREE.Group,
  mat: Material,
  [x, y, z]: XYZ,
  r: number,
  depth: number,
  segments = 22,
) {
  const geometry = new THREE.CylinderGeometry(r, r, depth, segments)
  geometry.rotateX(Math.PI / 2)
  return attach(g, geometry, mat, [x, y, z])
}

export function screw(g: THREE.Group, m: Trim, [x, y, z]: XYZ, r = 0.0036) {
  disc(g, m.deep, [x, y, z], r * 1.21, r * 0.3, 10)
  disc(g, m.rim, [x, y, z + r * 0.18], r, r * 0.4, 10)
  disc(g, m.rubber, [x, y, z + r * 0.41], r * 0.54, r * 0.13, 6)
}

export function plane(g: THREE.Group, m: Material, p: XYZ, w: number, h: number) {
  return attach(g, new THREE.PlaneGeometry(w, h), m, p)
}

// Dynamic LCDs share the same night dimmer. Avoid rebuilding a mip chain
// or re-uploading a texture while its visible values have not changed.
export function lcd(width: number, height: number) {
  const map = paintTexture(width, height, () => {})
  map.generateMipmaps = false
  map.minFilter = THREE.LinearFilter
  map.anisotropy = 1
  const ctx = (map.image as HTMLCanvasElement).getContext('2d')
  if (!ctx) throw new Error('无法初始化赛车仪表')
  const glass = new THREE.MeshBasicMaterial({ map, toneMapped: false })
  function refresh(sky: Race['sky'], changed: boolean) {
    glass.color.setScalar(sky.night ? 0.65 : sky.dusk ? 0.86 : 1)
    if (changed) map.needsUpdate = true
  }
  return { ctx, glass, refresh }
}

export function inscription(
  g: THREE.Group,
  p: XYZ,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const map = paintTexture(768, 192, draw)
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  return plane(g, mat, p, w, h)
}
