import * as THREE from 'three'
import { type Car, gear, type Race } from '../game/race.ts'
import type { Model } from '../game/vehicles.ts'
import { paintTexture } from './graphics.ts'
import { box, combine } from './parts.ts'
import { dialAccent, marque, plane, screw, type Trim } from './trim.ts'

// A fixed digital cluster behind the moving wheel.
// Use the same gear and engine speed as the gearbox and sound model.
export function instruments(parent: THREE.Group, m: Trim, model: Model) {
  const dash = new THREE.Group()
  const accent = dialAccent[model]
  const housing = model === 'huracan' ? m.gunmetal : m.carbon
  box(dash, m.rubber, [0, 0, -0.011], [0.256, 0.139, 0.039], 0.013)
  box(dash, housing, [0, 0, 0.002], [0.25, 0.135, 0.018], 0.008)
  box(dash, m.deep, [0, -0.006, 0.011], [0.226, 0.106, 0.006], 0.004)
  for (const side of [-1, 1]) {
    for (const row of [-1, 1]) screw(dash, m, [0.117 * side, 0.053 * row, 0.011], 0.0031)
    box(dash, m.rim, [0.118 * side, 0, 0.011], [0.002, 0.047, 0.001])
  }
  box(dash, m.deep, [0, 0.056, 0.011], [0.198, 0.017, 0.003], 0.003)
  const lcd = paintTexture(640, 336, () => {})
  lcd.generateMipmaps = false
  lcd.minFilter = THREE.LinearFilter
  lcd.anisotropy = 1
  const ctx = (lcd.image as HTMLCanvasElement).getContext('2d')
  if (!ctx) throw new Error('无法初始化赛车仪表')
  plane(dash, new THREE.MeshBasicMaterial({ map: lcd }), [0, 0, 0.0143], 0.221, 0.129)
  combine(dash)
  parent.add(dash)
  dash.position.set(0, -0.14, -0.603)
  dash.scale.setScalar(0.86)
  dash.rotation.x = -0.21
  const bg = ctx.createLinearGradient(0, 0, 0, 336)
  bg.addColorStop(0, '#03050a')
  bg.addColorStop(0.19, '#080b11')
  bg.addColorStop(0.21, '#142333')
  bg.addColorStop(1, '#00040b')
  function rect(x: number, y: number, w: number, h: number, color: string) {
    if (!ctx) return
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function digits(text: string, x: number, y: number, size: number, color: string, width: number) {
    if (!ctx) return
    ctx.font = `700 ${size}px Barlow, Arial, sans-serif`
    ctx.fillStyle = color
    ctx.fillText(text, x, y, width)
  }
  ctx.textAlign = 'center'
  let previous = ''
  function update(car: Car, race: Race) {
    const speed = Math.round(3.6 * Math.abs(car.speed))
    const selected = gear(car.speed, car.spec, car.gearIndex, car.kit.manual)
    const rpm = car.rpm
    const rev = 10 * Math.round((rpm * car.spec.redline) / 10)
    const lap = Math.min(car.lapTimes.length + 1, race.laps)
    const pedal = car.braking ? -Math.max(1, Math.round(-car.pedal * 24)) : Math.round(car.throttle * 24)
    const trip = car.street
      ? `${(car.street.travel / 1000).toFixed(2)} KM`
      : race.trial
        ? `LAP  ${lap} / ∞`
        : `LAP  ${lap} / ${race.laps}`
    const key = [speed, selected, rev, trip, pedal].join('/')
    if (key === previous) return
    previous = key
    if (!ctx) return
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 640, 336)
    const limit = rpm >= 0.96
    const n = Math.max(0, Math.round((rpm - 0.48) * 30))
    for (let i = 0; i < 15; i++) {
      const color = limit ? '#62c7ff' : i < 5 ? '#44ff8b' : i < 10 ? '#ffd933' : '#ff4144'
      const x = 54 + i * 38
      const on = i < n
      ctx.fillStyle = on ? color : '#232b2f'
      ctx.beginPath()
      ctx.arc(x, 23, 12, 0, Math.PI * 2)
      ctx.fill()
      if (on) {
        const flare = ctx.createRadialGradient(x, 23, 1, x, 23, 34)
        flare.addColorStop(0, '#ffffe7')
        flare.addColorStop(0.3, `${color}b0`)
        flare.addColorStop(1, `${color}00`)
        ctx.fillStyle = flare
        ctx.fillRect(x - 35, -10, 70, 70)
      }
    }
    for (let i = 0; i < 48; i++)
      rect(10 + i * 13, 52, 10, 16, i < rpm * 48 ? (limit ? '#ff654a' : accent) : '#344052')
    rect(232, 80, 3, 246, '#445567')
    rect(416, 80, 3, 246, '#445567')
    rect(243, 80, 165, 246, limit ? '#e53232' : '#07121c')
    digits(marque[model], 121, 118, 30, accent, 210)
    digits(String(speed), 120, 243, 143, '#f3fbff', 214)
    digits('KM/H', 120, 303, 42, '#90a9c2', 180)
    digits(
      selected,
      325,
      265,
      221,
      selected === 'N' ? '#69ffa6' : selected === 'R' ? '#ff5040' : '#fff',
      156,
    )
    digits('GEAR', 325, 304, 26, '#a8becf', 141)
    digits(trip, 527, 127, 41, '#ddeaff', 190)
    rect(432, 148, 194, 3, '#45586b')
    digits('RPM', 527, 185, 28, '#8ca6be', 190)
    digits(String(rev), 527, 249, 65, limit ? '#ff8257' : accent, 187)
    digits(pedal < 0 ? 'BRAKE' : 'THR', 472, 306, 23, pedal < 0 ? '#ff5241' : '#bbc5d3', 80)
    rect(522, 282, 106, 25, '#203242')
    rect(522, 282, (106 * Math.abs(pedal)) / 24, 25, pedal < 0 ? '#ff432a' : '#57fb9b')
    lcd.needsUpdate = true
  }
  return { dash, update }
}
