import { tr } from '../i18n.ts'
// Stored choices are indices. Keep the six team colours first and append new
// options so a saved configuration also works when the garage grows.
export const paints = [
  { name: tr('烈焰红'), color: '#f50916', accent: '#ff5730', shade: '#94001a' },
  { name: tr('极光蓝'), color: '#0350ff', accent: '#19cfff', shade: '#003295' },
  { name: tr('珍珠白'), color: '#e8ebf1', accent: '#00e4c0', shade: '#424c61' },
  { name: tr('青柠绿'), color: '#83ed13', accent: '#eaff13', shade: '#204d04' },
  { name: tr('熔岩橙'), color: '#ff7405', accent: '#ffdc13', shade: '#a62704' },
  { name: tr('电光紫'), color: '#901ddf', accent: '#ff43a7', shade: '#4c0084' },
  { name: tr('竞速黄'), color: '#ffd208', accent: '#ff4817', shade: '#af5c03' },
  { name: tr('曜石黑'), color: '#21262e', accent: '#eab852', shade: '#080a12' },
  { name: tr('孔雀青'), color: '#00c9bc', accent: '#d5ff36', shade: '#005d73' },
  { name: tr('玫瑰粉'), color: '#ff3186', accent: '#69f9ff', shade: '#981059' },
  { name: tr('英伦绿'), color: '#006948', accent: '#e9cc74', shade: '#00382d' },
  { name: tr('钛空银'), color: '#949ca9', accent: '#ff3a21', shade: '#2a3340' },
] as const
export type Paint = { name: string; color: string; accent: string; shade: string; custom?: boolean }
export type LiveryOptions = {
  paint?: number
  pattern?: number
  primaryColor?: string
  accentColor?: string
  raceNumber?: number
}
export type Livery = { paint: number; pattern: number; palette: Paint; raceNumber: number }

export const patterns = [
  { name: tr('车队'), description: tr('车队徽记与细线拉花') },
  { name: tr('双纵带'), description: tr('两道宽条纹纵贯车身') },
  { name: tr('破风'), description: tr('斜切深色色块配亮色描边') },
  { name: tr('方格旗'), description: tr('黑白相间的冲线旗格纹') },
  { name: tr('闪电'), description: tr('亮色闪电折线从车头掠向车尾') },
  { name: tr('素色'), description: tr('保留赛车编号，突出原色车漆') },
] as const
export type Pattern = (typeof patterns)[number]

export const teams = [
  { name: 'BLAZE', color: '#f32b3c' },
  { name: 'FROST', color: '#1477ff' },
  { name: 'SILVER', color: '#30bdaf' },
  { name: 'VIPER', color: '#83c324' },
  { name: 'EMBER', color: '#ff8e19' },
  { name: 'PULSE', color: '#b75ae9' },
].map((team, index) => {
  const { color: paint, accent, shade } = paints[index]
  return { ...team, paint, accent, shade }
})

export function paintFor(id: number, paint?: number) {
  return paint !== undefined && Number.isInteger(paint) && paints[paint] ? paint : teams[id] ? id : 0
}

export function patternFor(id: number, pattern?: number) {
  if (pattern !== undefined && Number.isInteger(pattern) && patterns[pattern]) return pattern
  return id > 1 && teams[id] ? id - 1 : 0
}

export function hexColor(value: unknown) {
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase()
}

export const numberText = (n: number) => String(n).padStart(2, '0')

// Keep the base preset and validate each override independently. The same
// projection restores old garages and preserves paint during a mechanical reset.
export function readLivery(id: number, options: LiveryOptions) {
  const paint = paintFor(id, options.paint)
  const pattern = patternFor(id, options.pattern)
  const primaryColor = hexColor(options.primaryColor)
  const accentColor = hexColor(options.accentColor)
  const n = options.raceNumber
  return {
    paint,
    pattern,
    ...(primaryColor && primaryColor !== paints[paint].color && { primaryColor }),
    ...(accentColor && accentColor !== paints[paint].accent && { accentColor }),
    ...(n !== undefined && Number.isInteger(n) && n >= 1 && n <= 99 && { raceNumber: n }),
  }
}

export function liveryFor(id: number, options: LiveryOptions = {}): Livery {
  const { paint, pattern, primaryColor, accentColor, raceNumber = id + 1 } = readLivery(id, options)
  const base = paints[paint]
  let palette: Paint = base
  if (primaryColor || accentColor) {
    const color = primaryColor ?? base.color
    const accent = accentColor ?? base.accent
    const shade = primaryColor
      ? color.replace(/[a-f0-9]{2}/g, (channel) =>
          Math.round(Number.parseInt(channel, 16) * 0.45)
            .toString(16)
            .padStart(2, '0'),
        )
      : base.shade
    palette = { name: tr('自定义'), color, accent, shade, custom: true }
  }
  return { paint, pattern, palette, raceNumber }
}

// A model may outlive the race that created it. Never retain the whole car.
export function copyLivery({ paint, pattern, palette, raceNumber }: Livery): Livery {
  return { paint, pattern, palette, raceNumber }
}

export function sameLivery(a: Livery, b: Livery) {
  return (
    a.paint === b.paint &&
    a.pattern === b.pattern &&
    a.raceNumber === b.raceNumber &&
    a.palette.color === b.palette.color &&
    a.palette.accent === b.palette.accent
  )
}
