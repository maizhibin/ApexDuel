import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import { shiftCue } from '../game/gearbox.ts'
import { type Car, gear, type Race } from '../game/race.ts'
import type { Model } from '../game/vehicles.ts'
import { clusterMount, layouts } from './cockpit-layout.ts'
import { patch } from './gt-body.ts'
import { box, combine, rod } from './parts.ts'
import { dialAccent, lcd, marque, plane, screw, type Trim, tube } from './trim.ts'

export function readings(car: Car, race: Race) {
  const cue = car.kit.manual && race.phase === 'racing' && car.finish === null ? shiftCue(car) : ''
  const lap = Math.min(car.lapTimes.length + 1, race.laps)
  const trip = car.street
    ? `${(car.street.travel / 1000).toFixed(2)} KM`
    : `LAP ${lap} / ${race.trial ? '∞' : race.laps}`
  return {
    speed: String(Math.round(3.6 * Math.abs(car.speed))),
    gear: gear(car.speed, car.spec, car.gearIndex, car.kit.manual),
    rev: String(10 * Math.round((car.rpm * car.spec.redline) / 10)),
    shift: car.kit.manual ? cue === 'up' || cue === 'cut' : car.rpm >= 0.96,
    cue,
    trip,
    pedal: car.braking ? -Math.max(1, Math.round(-car.pedal * 24)) : Math.round(car.throttle * 24),
  }
}

function screen(ctx: CanvasRenderingContext2D, model: Model) {
  const { meter } = layouts[model]
  const accent = dialAccent[model]
  const white = '#f6faff'
  const gray = '#b6c7d4'
  const dark = '#060a0e'
  const red = '#ff4334'
  const amber = '#ffcc2d'
  const green = '#4ff491'
  const face = ctx.createLinearGradient(0, 0, 0, 336)
  face.addColorStop(0, '#121a20')
  face.addColorStop(0.14, '#030609')
  face.addColorStop(0.15, '#16232e')
  face.addColorStop(1, '#03070a')
  ctx.textAlign = 'center'
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function digits(text: string, x: number, y: number, size: number, color: string, width: number) {
    ctx.font = `700 ${size}px Barlow, Arial, sans-serif`
    ctx.fillStyle = color
    ctx.fillText(text, x, y, width)
  }
  function arc(x: number, y: number, radius: number, progress: number, color: string) {
    const start = 0.78 * Math.PI
    const sweep = Math.PI * 1.44
    for (let i = 0; i < 36; i++) {
      ctx.beginPath()
      ctx.arc(x, y, radius, start + (sweep * i) / 36, start + (sweep * (i + 0.86)) / 36)
      ctx.strokeStyle = i < progress * 36 ? (i > 31 ? red : color) : '#36434e'
      ctx.lineWidth = i % 3 === 0 ? 19 : 12
      ctx.stroke()
    }
  }
  const ledCount = meter === 'paper' ? 12 : meter === 'race' ? 16 : 15
  const inward = meter === 'wedge' || meter === 'race'
  // Bake each lens bloom once. Only the row of lit lenses changes at speed.
  const lamps = [green, amber, red, '#42acff'].map((color) => {
    const lens = ctx.createRadialGradient(0, 0, 0, 0, 0, 24)
    lens.addColorStop(0, white)
    lens.addColorStop(0.36, color)
    lens.addColorStop(0.53, color)
    lens.addColorStop(0.56, `${color}55`)
    lens.addColorStop(1, `${color}00`)
    return lens
  })
  let previous = ''
  return (car: Car, race: Race) => {
    const { speed, gear, rev, shift, cue, trip, pedal } = readings(car, race)
    const rpm = clamp(car.rpm, 0, 1)
    const lit = clamp(Math.round(((rpm - 0.49) / 0.47) * ledCount), 0, ledCount)
    const key = [speed, gear, rev, shift, cue, lit, trip, pedal, race.sky.night].join('/')
    if (key === previous) return false
    previous = key
    ctx.fillStyle = face
    ctx.fillRect(0, 0, 640, 336)
    for (let i = 0; i < ledCount; i++) {
      const order = inward ? 2 * Math.min(i, ledCount - i - 1) : i
      const warning = cue === 'cut' || cue === 'blocked'
      const index = warning ? 2 : shift ? 3 : Math.floor((order * 3) / ledCount)
      ctx.save()
      ctx.translate(40 + (560 * i) / (ledCount - 1), 24)
      ctx.fillStyle = '#23313c'
      ctx.beginPath()
      ctx.arc(0, 0, 12, 0, 2 * Math.PI)
      ctx.fill()
      if (warning || shift || order < lit) {
        ctx.fillStyle = lamps[index]
        ctx.fillRect(-24, -24, 48, 48)
      }
      ctx.restore()
    }
    // In manual mode the lamps agree with the existing HUD and gearbox.
    // Keep the selected gear legible when a downshift is refused.
    if (cue === 'blocked' || cue === 'down') {
      rect(227, 3, 186, 42, cue === 'blocked' ? '#a40907' : '#ffbc1a')
      digits(cue === 'blocked' ? 'LOCK' : 'DOWN', 320, 37, 35, cue === 'blocked' ? white : dark, 172)
    }
    const ink = gear === 'R' ? red : gear === 'N' ? green : white
    const active = shift ? red : accent
    const input = pedal < 0 ? red : green
    function pedals(x: number, y: number, w: number) {
      digits(pedal < 0 ? 'BRK' : 'THR', x + 33, y + 19, 26, gray, 62)
      rect(x + 72, y, w - 72, 20, '#283640')
      rect(x + 72, y, ((w - 72) * Math.abs(pedal)) / 24, 20, input)
    }
    function revs(x: number, y: number, w: number, h: number) {
      for (let i = 0; i < 40; i++)
        rect(x + (w * i) / 40, y, w / 40 - 3, h, i < rpm * 40 ? active : '#33424f')
    }
    switch (meter) {
      case 'paper': {
        // A positive LCD reverses polarity for night driving.
        const paper = race.sky.night ? '#17232b' : '#e4ece6'
        const text = race.sky.night ? white : '#0c151b'
        rect(0, 53, 640, 231, paper)
        rect(202, 53, 5, 231, dark)
        rect(442, 53, 5, 231, dark)
        rect(207, 53, 235, 231, shift ? '#c4201d' : dark)
        digits(trip, 102, 107, 38, text, 184)
        digits(rev, 102, 203, 87, text, 184)
        digits('RPM', 102, 251, 33, text, 171)
        digits(gear, 324, 253, 249, ink, 181)
        digits('KM/H', 543, 104, 36, text, 173)
        digits(speed, 543, 241, 152, text, 174)
        digits(marque[model], 122, 322, 33, accent, 230)
        revs(248, 298, 166, 23)
        pedals(426, 300, 202)
        break
      }
      case 'dial':
      case 'twin': {
        const twin = meter === 'twin'
        const x = twin ? 496 : 160
        arc(x, 197, 125, rpm, active)
        if (twin) arc(144, 197, 125, Math.abs(car.speed) / car.spec.top, white)
        digits(twin ? rev : gear, x, twin ? 217 : 258, twin ? 84 : 201, twin ? white : ink, 194)
        digits(twin ? 'RPM' : rev, x, 308, twin ? 32 : 58, active, 172)
        if (twin) {
          digits(gear, 320, 236, 124, ink, 72)
          digits(trip, 320, 95, 26, white, 123)
          digits(speed, 144, 226, 106, white, 188)
          digits('KM/H', 144, 301, 32, gray, 146)
          pedals(226, 289, 188)
        } else {
          digits(marque[model], 470, 102, 38, accent, 290)
          digits(speed, 419, 237, 162, white, 200)
          digits('KM/H', 577, 233, 30, gray, 86)
          rect(311, 254, 318, 3, '#617182')
          digits(trip, 393, 304, 34, white, 151)
          pedals(475, 283, 151)
        }
        break
      }
      case 'wedge':
      case 'race': {
        const wedge = meter === 'wedge'
        ctx.beginPath()
        for (const [x, y] of [
          [-87, 60],
          [87, 60],
          [119, 178],
          [76, 324],
          [-76, 324],
          [-119, 178],
        ])
          ctx.lineTo(320 + x * (wedge ? 1 : 0.88), y)
        ctx.closePath()
        ctx.fillStyle = shift ? '#c42a25' : wedge ? '#142011' : '#0a141e'
        ctx.fill()
        ctx.strokeStyle = active
        ctx.lineWidth = 6
        ctx.stroke()
        digits(gear, 320, 277, 232, ink, 151)
        const sx = wedge ? 535 : 106
        const rx = 640 - sx
        for (const x of [sx, rx]) {
          const sign = x < 320 ? 1 : -1
          for (let i = 0; i < 17; i++)
            rect(
              x + sign * (i * 11 - 91),
              84 - (wedge ? i * 1.58 : 0),
              8,
              30,
              i < rpm * 17 ? active : '#36444c',
            )
        }
        digits(speed, sx, 237, 139, white, 174)
        digits('KM/H', sx, 292, 40, gray, 175)
        digits(trip, rx, 161, 38, white, 181)
        digits(rev, rx, 242, 75, active, 179)
        pedals(rx - 87, 278, 176)
        break
      }
      case 'band': {
        rect(0, 52, 180, 284, shift ? '#c62417' : accent)
        digits(gear, 90, 286, 264, shift ? white : dark, 168)
        revs(198, 61, 434, 35)
        digits(speed, 312, 251, 174, white, 218)
        digits('KM/H', 312, 309, 40, gray, 135)
        digits(trip, 536, 153, 38, white, 186)
        digits(rev, 536, 241, 80, active, 182)
        pedals(448, 282, 176)
        break
      }
      case 'split':
        revs(7, 55, 630, 22)
        rect(221, 89, 197, 241, shift ? red : '#cedce4')
        digits(gear, 320, 295, 238, shift ? white : dark, 181)
        digits(marque[model], 110, 133, 32, accent, 207)
        digits(speed, 110, 252, 140, white, 196)
        digits('KM/H', 110, 308, 40, gray, 174)
        digits(trip, 527, 135, 39, white, 195)
        rect(432, 151, 191, 3, '#596571')
        digits(rev, 527, 232, 85, active, 186)
        digits('RPM', 527, 263, 25, gray, 182)
        pedals(433, 289, 192)
        break
    }
    return true
  }
}

export function instruments(parent: THREE.Group, m: Trim, model: Model) {
  const { width: w, height: h, y, z, moving } = clusterMount(model)
  const dash = new THREE.Group()
  dash.position.set(0, y, z)
  dash.rotation.x = moving ? 0 : -0.215
  parent.add(dash)
  const { ctx, glass, refresh } = lcd(640, 336)
  const paint = screen(ctx, model)
  const { meter } = layouts[model]
  const pod = !moving && (meter === 'split' || meter === 'dial' || meter === 'band')
  // The top 48 pixels are the shift lights. Split their UVs onto a raised
  // light bar on cars with a separate module, keeping one texture upload.
  const body = pod ? (6 * h) / 7 : h
  const cy = (body - h) / 2
  const lip = moving ? 0.006 : meter === 'wedge' ? 0.017 : 0.013
  const material = meter === 'paper' || meter === 'dial' ? m.gunmetal : m.carbon
  box(dash, m.rubber, [0, cy, -0.014], [w + lip * 2.5, body + lip * 2, 0.033], lip * 0.7)
  box(dash, material, [0, cy, 0], [w + lip * 2.1, body + lip * 1.7, 0.011], lip * 0.45)
  box(dash, m.deep, [0, cy, 0.004], [w + 0.004, body + 0.004, 0.005], 0.002)
  const main = plane(dash, glass, [0, cy, 0.0067], w, body)
  if (pod) {
    const width = w * (meter === 'band' ? 0.76 : 0.87)
    const top = h / 2 + 0.006
    box(dash, m.carbon, [0, top, -0.003], [width + 0.032, h / 7 + 0.011, 0.028], 0.006)
    box(dash, m.deep, [0, top, 0.011], [width + 0.002, h / 7 + 0.002, 0.002])
    const bar = plane(dash, glass, [0, top, 0.0122], width, h / 7)
    for (const [face, start, end] of [
      [main, 0, 6 / 7],
      [bar, 6 / 7, 1],
    ] as const) {
      const uv = face.geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) ? end : start)
    }
    for (const s of [-1, 1]) screw(dash, m, [s * (width / 2 + 0.008), top, 0.011], 0.003)
  }
  if (!moving) {
    for (const s of [-1, 1]) {
      for (const t of [-1, 1])
        screw(dash, m, [s * (w / 2 + 0.007), cy + t * (body / 2 - 0.002), 0.006], 0.003)
      if (meter === 'wedge') {
        const x = s * (w / 2 + 0.006)
        for (const t of [-1, 1]) {
          rod(dash, m.cloth, [x, t * h * 0.55, 0.002], [x + s * 0.027, 0, -0.003], 0.01)
          rod(dash, m.trim, [x, t * h * 0.53, 0.012], [x + s * 0.026, 0, 0.007], 0.0018)
        }
      } else if (meter === 'paper') {
        box(dash, m.rubber, [s * (w / 2 + 0.012), 0, -0.005], [0.019, h * 0.68, 0.032], 0.005)
        for (let i = -2; i <= 2; i++)
          box(dash, m.rim, [s * (w / 2 + 0.012), i * 0.012, 0.011], [0.01, 0.002, 0.002])
      } else {
        box(dash, m.rim, [s * (w / 2 + 0.008), cy, 0.006], [0.002, body / 2, 0.001])
      }
    }
    if (meter === 'band' || meter === 'twin' || meter === 'paper') {
      // Recess the wider units under a curved, flocked anti-glare hood.
      const edge = w / 2 + 0.024
      const roof = h / 2 + (pod ? 0.032 : 0.023)
      const hood = tube(
        dash,
        m.suede,
        [
          [-edge, 0, 0],
          [-edge * 0.83, roof * 0.86, 0.009],
          [0, roof, 0.019],
          [edge * 0.83, roof * 0.86, 0.009],
          [edge, 0, 0],
        ],
        0.01,
        12,
        36,
      )
      patch(dash, m.carbon, 36, 2, (u, v) => {
        const p = hood.geometry.parameters.path.getPoint(u)
        return [p.x * (1 - 0.14 * v), p.y - 0.064 * v, p.z - 0.075 * v]
      })
    }
    // The backing and the stanchion move with the cluster on narrow panes.
    box(dash, m.gunmetal, [0, -0.075, -0.047], [0.105, 0.099, 0.059], 0.009)
    box(dash, m.carbon, [0, -0.086, -0.017], [0.139, 0.081, 0.013], 0.005)
  }
  combine(dash)
  return (car: Car, race: Race) => {
    refresh(race.sky, paint(car, race))
  }
}
