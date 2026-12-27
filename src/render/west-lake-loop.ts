import type { Texture } from 'three'
import { paintTexture, solid, tile } from './graphics.ts'

// The first metre must be driveable before the downloads finish. Bind a
// tiny fallback, then replace its image without rebuilding any geometry.
type TileOptions = {
  mask?: boolean
  repeat?: boolean
  quadrant?: 0 | 1 | 2 | 3
  limit?: number
  tint?: string
}

export function lakeArtwork(changed: () => void, compact: boolean) {
  const sheets = new Map<string, ((img: HTMLImageElement) => void)[]>()
  const textures = new Set<Texture>()
  const pending = new Set<HTMLImageElement>()
  const load = (url: URL, name: string, options: TileOptions = {}) => {
    const { mask, repeat, quadrant, tint } = options
    const map: Texture = paintTexture(32, 32, (ctx) => {
      ctx.fillStyle = tint ?? (mask ? '#537340' : '#948f80')
      if (name === 'city-facade') {
        ctx.fillStyle = '#c3b9a5'
        ctx.fillRect(0, 0, 32, 32)
        ctx.fillStyle = '#455760'
        for (let row = 0; row < 3; row++)
          for (let bay = 0; bay < 4; bay++) ctx.fillRect(1 + bay * 8, 2 + row * 10.67, 6, 7)
      } else if (mask) {
        ctx.beginPath()
        ctx.ellipse(16, 14, 14, 13, 0, 0, Math.PI * 2)
        ctx.fill()
      } else ctx.fillRect(0, 0, 32, 32)
    })
    if (repeat || quadrant !== undefined) tile(map)
    textures.add(map)
    map.anisotropy = compact ? 2 : mask ? 2 : 4
    const material = solid(map, mask ? { alphaTest: 0.44, alphaToCoverage: true } : {})
    material.name = name
    const consumers = sheets.get(url.href) ?? []
    sheets.set(url.href, consumers)
    consumers.push((image) => {
      const { naturalWidth: w, naturalHeight: h } = image
      const cols = quadrant === undefined ? 1 : 2
      const pad = cols === 1 ? 0 : Math.round(w * 0.003)
      const sw = Math.floor(w / cols) - 2 * pad,
        sh = Math.floor(h / cols) - 2 * pad
      const limit = compact ? (options.limit ?? 512) : Infinity
      const scale = Math.min(1, limit / Math.max(sw, sh))
      let source: HTMLCanvasElement | HTMLImageElement = image
      if (cols > 1 || scale < 1) {
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(sw * scale)
        canvas.height = Math.round(sh * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const q = quadrant ?? 0
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(
          image,
          ((q % 2) * w) / 2 + pad,
          (Math.floor(q / 2) * h) / 2 + pad,
          sw,
          sh,
          0,
          0,
          canvas.width,
          canvas.height,
        )
        source = canvas
      }
      map.dispose()
      map.image = source
      map.needsUpdate = true
    })
    return material
  }
  const loop = lakeMaterials(compact, load)
  // One decode per source. The scene owns the maps, so a late response
  // cannot change a new visit, even on a rapid forward/reverse switch.
  for (const [url, consumers] of sheets) {
    const image = new Image()
    pending.add(image)
    image.decoding = 'async'
    const done = () => {
      image.onload = image.onerror = null
      pending.delete(image)
      if (!pending.size) changed()
    }
    image.onload = () => {
      for (const apply of consumers) apply(image)
      done()
    }
    image.onerror = done
    image.src = url
  }
  function dispose() {
    for (const image of pending) image.onload = image.onerror = null
    pending.clear()
    // These two textures are only bound as shader uniforms. disposeGroup
    // releases the regular material maps along with their geometry.
    loop.asphalt.map?.dispose()
    loop.hills.map?.dispose()
  }
  return { ...loop, textures, dispose }
}

// Keep the layout independent of image decoding. A source may supply
// several individually repeatable materials, e.g. all four kinds of bay.
export function lakeMaterials(
  compact: boolean,
  load: (url: URL, name: string, options?: TileOptions) => ReturnType<typeof solid>,
) {
  // Vite resolves these local sheets to hashed URLs for the website.
  // The file:// build uses its single embedded copy at either quality.
  const source = (file: string, avenue = false) => {
    if (compact && !import.meta.env?.APEX_PORTABLE)
      return new URL(`../art/lake-touch/${file}.webp`, import.meta.url)
    if (avenue) return new URL(`../art/beishan/${file}.webp`, import.meta.url)
    return new URL(`../art/west-lake/${file}.webp`, import.meta.url)
  }
  const iron = solid()
  iron.name = 'beishan-iron'
  const avenue = {
    compact,
    timber: load(source('materials', true), 'beishan-stone', {
      limit: 896,
    }),
    estate: load(source('estate', true), 'beishan-estate', {
      limit: 768,
    }),
    crown: load(source('canopy', true), 'beishan-crown', {
      mask: true,
      limit: 736,
    }),
    spray: load(source('spray', true), 'beishan-spray', { mask: true }),
    lotus: load(source('lotus', true), 'lotus', {
      mask: true,
      limit: 384,
    }),
    willow: load(source('willow', true), 'beishan-willow', {
      mask: true,
    }),
    expo: load(source('expo'), 'beishan-expo', {
      limit: 768,
      tint: '#cc996f',
    }),
    iron,
  }
  const ground = source('ground')
  const facade = source('bays')
  const masonry = source('masonry')
  const walls = ([0, 1, 2, 3] as const).map((quadrant) =>
    load(facade, 'city-facade', { quadrant, limit: 448 }),
  )
  const loop = {
    compact,
    avenue,
    walls,
    front: load(source('frontage'), 'loop-front', {
      limit: 704,
    }),
    plane: load(source('plane-spray'), 'loop-plane', {
      mask: true,
      limit: 384,
    }),
    shops: load(source('shopfronts'), 'city-shops', {
      limit: 768,
    }),
    walk: load(ground, 'pavement-detail', { quadrant: 1, limit: 320 }),
    lawn: load(ground, 'loop-lawn', { quadrant: 3, limit: 320, tint: '#617449' }),
    bank: load(source('shore'), 'loop-bank', {
      quadrant: 0,
      limit: 320,
    }),
    plaster: load(masonry, 'loop-plaster', { quadrant: 1, limit: 256 }),
    masonry: load(masonry, 'loop-masonry'),
    deck: load(source('causeway'), 'loop-deck', {
      quadrant: 1,
      limit: 320,
    }),
    temple: load(source('temple'), 'loop-temple'),
    facades: load(source('facades'), 'loop-facades'),
    asphalt: load(source('asphalt'), 'loop-asphalt', {
      repeat: true,
      tint: '#454545',
    }),
    bark: load(source('bark'), 'avenue-bark', { repeat: true }),
    lotus: load(source('lily-pads'), 'loop-lotus', {
      repeat: true,
      limit: 384,
    }),
    garden: load(source('garden'), 'lake-garden', {
      mask: true,
      limit: 544,
    }),
    verge: load(source('verge'), 'lake-verge', { mask: true }),
    tuft: load(source('lawn-tuft'), 'loop-tuft', { mask: true, limit: 384 }),
    trees: load(source('trees'), 'canopy', {
      mask: true,
      limit: 896,
    }),
    willow: load(source('weeping-willow'), 'loop-willow', {
      mask: true,
    }),
    hills: load(source('hills'), 'loop-hills'),
  }
  return loop
}

export type Loop = ReturnType<typeof lakeMaterials>
