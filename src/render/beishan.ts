import type { Texture } from 'three'
import type { Circuit } from '../game/circuit.ts'
import { busStops } from '../game/city-data.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouNearest } from '../game/hangzhou.ts'
import { paintTexture, seeded, solid } from './graphics.ts'

// Local chainage crosses the start line. All Hangzhou scenery is constructed
// once in the forward frame, including when the whole map is rotated for reverse.
export const west = -240
export const east = 320
export function onBeishan(s: number, length: number) {
  const d = s > length / 2 ? s - length : s
  return d >= west && d < east
}

export function avenueTrees(c: Circuit) {
  const net = streetNetwork()
  const random = seeded(1907)
  const stops = busStops.map(([, x, z]) => {
    const { s } = hangzhouNearest(x, z)
    const p = c.at(s)
    const side = Math.sign((z - p.z) * p.tx - (x - p.x) * p.tz)
    return { side, s: s > c.length / 2 ? s - c.length : s }
  })
  const spacing = c.length / Math.round(c.length / 46)
  const result: { s: number; offset: number }[] = []
  for (const side of [-1, 1]) {
    for (let s = west + 3 + random() * 5; s < east - 2; s += 8.9 + random() * 3.1) {
      const offset = side * (8.84 + random() * 0.42)
      const p = c.at(s, offset)
      const lamp = (s + 22) / spacing
      if (
        net.nearest(p.x, p.z).edge < 4.2 ||
        Math.abs(lamp - Math.round(lamp)) * spacing < 1.2 ||
        stops.some((b) => b.side === side && Math.abs(s - b.s) < 5) ||
        (side > 0 && (Math.abs(s - 8) < 2 || Math.abs(s - 136) < 6)) ||
        (side < 0 && (Math.abs(s - 228) < 6 || Math.abs(s - 34) < 4.8))
      )
        continue
      result.push({ s, offset })
    }
  }
  return result
}

// Vite embeds these resources in the stand-alone build. The web build only
// requests them on a visit to the lake. Keep drawing through a slow connection.
const images = new Map<string, HTMLImageElement>()
export function avenueMaterials(changed: () => void) {
  let pending = 0
  function load(url: URL, name: string, foliage = false) {
    const map: Texture = paintTexture(32, 32, (ctx) => {
      if (foliage) {
        ctx.fillStyle = '#477a3c'
        ctx.beginPath()
        ctx.ellipse(16, 14, 14, 13, 0, 0, 2 * Math.PI)
        ctx.fill()
      } else {
        ctx.fillStyle = '#98917e'
        ctx.fillRect(0, 0, 32, 32)
      }
    })
    map.anisotropy = foliage ? 2 : 4
    const m = solid(map, foliage ? { alphaTest: 0.44, alphaToCoverage: true } : {})
    m.name = name
    const img = images.get(name) ?? new Image()
    function ready() {
      map.dispose()
      map.image = img
      map.needsUpdate = true
    }
    if (img.complete && img.naturalWidth) ready()
    else {
      pending++
      img.decoding = 'async'
      img.onload = () => {
        images.set(name, img)
        ready()
        complete()
      }
      function complete() {
        img.onload = img.onerror = null
        if (!--pending) changed()
      }
      img.onerror = complete
      img.src = url.href
    }
    return m
  }
  const timber = load(new URL('../art/beishan/materials.webp', import.meta.url), 'beishan-stone')
  const estate = load(new URL('../art/beishan/estate.webp', import.meta.url), 'beishan-estate')
  const crown = load(new URL('../art/beishan/canopy.webp', import.meta.url), 'beishan-crown', true)
  const spray = load(new URL('../art/beishan/spray.webp', import.meta.url), 'beishan-spray', true)
  const lotus = load(new URL('../art/beishan/lotus.webp', import.meta.url), 'lotus', true)
  const willow = load(new URL('../art/beishan/willow.webp', import.meta.url), 'beishan-willow', true)
  const iron = solid()
  iron.name = 'beishan-iron'
  return { timber, estate, crown, spray, iron, lotus, willow }
}
export type Avenue = ReturnType<typeof avenueMaterials>
