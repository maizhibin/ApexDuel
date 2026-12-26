import { driverName, type Race } from '../game/race.ts'
import { tr, trackText } from '../i18n.ts'
import type { Shot } from '../render/replay-camera.ts'
import type { makeView } from '../render/view.ts'

type Size = { width: number; height: number }

// The preview and the downloaded print use the same small transparent
// strip. It is never copied from the DOM, so no controls enter the PNG.
export function signature(canvas: HTMLCanvasElement, size: Size, race: Race, driver: number) {
  const car = race.cars[driver]
  const portrait = size.height > size.width
  const full = portrait ? 700 : 1100
  const scale = Math.min(size.width / full, size.height / 380)
  canvas.width = size.width
  canvas.height = Math.round(scale * (portrait ? 142 : 105))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(scale, scale)
  const w = canvas.width / scale
  const h = canvas.height / scale
  const shade = ctx.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#050b1800')
  shade.addColorStop(0.7, '#030711ac')
  shade.addColorStop(1, '#020610ed')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)
  const base = h - (portrait ? 59 : 28)
  ctx.font = 'italic 900 38px Barlow, sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText('APEX', 29, base)
  ctx.fillStyle = '#ffd31d'
  ctx.fillText('DUEL', 29 + ctx.measureText('APEX').width, base)
  const course = trackText(race.circuit.name) + (race.circuit.reversed ? ` ${tr('· 反向')}` : '')
  ctx.fillStyle = '#fff'
  ctx.font = '700 19px Barlow, "PingFang SC", sans-serif'
  ctx.fillText(
    `${course}　/　${driverName(race, car)} · ${car.spec.short}`,
    portrait ? 31 : 251,
    h - 30,
    portrait ? w - 60 : w - 480,
  )
  if (!portrait) {
    ctx.fillStyle = '#ffffff80'
    ctx.fillRect(228, h - 53, 1, h - 76)
  }
  ctx.textAlign = 'right'
  ctx.font = 'italic 700 48px "Barlow Condensed", sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText(String(Math.round(Math.abs(car.speed) * 3.6)), w - 94, base)
  ctx.fillStyle = '#ffd31d'
  ctx.font = 'italic 700 22px "Barlow Condensed", sans-serif'
  ctx.fillText('KM/H', w - 31, base)
}

export async function expose(
  view: Pick<Awaited<ReturnType<typeof makeView>>, 'capture'>,
  race: Race,
  shot: Shot,
  size: Size,
  stamp?: HTMLCanvasElement,
) {
  const buffer = document.createElement('canvas')
  buffer.width = size.width
  buffer.height = size.height
  try {
    const ctx = buffer.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('Canvas unavailable')
    view.capture(race, shot, ctx)
    if (stamp) ctx.drawImage(stamp, 0, size.height - stamp.height)
    const blob = await new Promise<Blob | null>((done) => buffer.toBlob(done, 'image/png'))
    if (!blob) throw new Error('PNG unavailable')
    return blob
  } finally {
    // Release even on a failed export on a memory-constrained phone.
    buffer.width = buffer.height = 1
  }
}
