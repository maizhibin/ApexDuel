import { tr } from '../i18n.ts'
import { clamp, mix } from './circuit.ts'
import type { LiveryOptions } from './livery.ts'
import type { Vehicle } from './vehicles.ts'

export const weatherNames = {
  clear: tr('晴天'),
  rain: tr('雨天'),
  snow: tr('雪天'),
  showers: tr('阵雨'),
}
export const timeNames = { day: tr('白天'), dusk: tr('黄昏'), night: tr('夜晚') }
export const lampNames = { auto: tr('自动'), on: tr('常亮'), off: tr('关闭') }
export type Weather = keyof typeof weatherNames
export type TimeOfDay = keyof typeof timeNames
export type Lamps = keyof typeof lampNames

// Game tuning, independent of the visual tread. Columns represent cornering
// grip on dry tarmac, standing water and compacted snow, then launch torque.
export const compounds = {
  slick: {
    name: tr('竞速光头胎'),
    code: 'S',
    color: '#ffce32',
    grip: [1, 0.48, 0.29],
    launch: 1,
    hint: tr('干地过弯快，积水时易打滑'),
  },
  drift: {
    name: tr('漂移光头胎'),
    code: 'D',
    color: '#ff6164',
    grip: [0.88, 0.44, 0.27],
    launch: 1,
    hint: tr('带油转向更容易甩尾，适合干地'),
  },
  sport: {
    name: tr('加速纹路胎'),
    code: 'T',
    color: '#46e9aa',
    grip: [0.944, 0.71, 0.43],
    launch: 1.16,
    hint: tr('起步和出弯加速快，适合阵雨'),
  },
  wet: {
    name: tr('全雨胎'),
    code: 'W',
    color: '#59bcff',
    grip: [0.84, 0.86, 0.49],
    launch: 0.96,
    hint: tr('深槽排水，湿地制动和转向更稳'),
  },
  winter: {
    name: tr('雪地胎'),
    code: 'N',
    color: '#e0ecfe',
    grip: [0.77, 0.68, 0.676],
    launch: 0.9,
    hint: tr('细密胎纹，雪地抓地力最强'),
  },
}
export type Tyre = keyof typeof compounds
export type Setup = LiveryOptions & {
  tyre: Tyre | 'auto'
  lamps: Lamps
  abs: boolean
  tcs: boolean
  manual: boolean
  maximum: number
  minimum: number
  lock: number
}
export const factory = (): Setup => ({
  tyre: 'auto',
  lamps: 'auto',
  abs: true,
  tcs: true,
  manual: false,
  maximum: 0,
  minimum: 0,
  lock: 32,
})
export function assistLabel({ abs, tcs, manual }: Pick<Setup, 'abs' | 'tcs' | 'manual'>) {
  const aids = abs && tcs ? '' : `ABS ${abs ? tr('开') : tr('关')} · TCS ${tcs ? tr('开') : tr('关')}`
  return manual ? (aids ? `MT · ${aids}` : tr('手动挡')) : aids
}
export const recommended: Record<Weather, Tyre> = {
  clear: 'slick',
  rain: 'wet',
  snow: 'winter',
  showers: 'sport',
}
export function chooseTyre(tyre: Setup['tyre'], weather: Weather) {
  return tyre === 'auto' ? recommended[weather] : tyre
}
export function limits(base: Vehicle, setup: Setup) {
  const max = clamp(Math.round(setup.maximum || base.top * 3.6), 80, 360)
  const min = clamp(Math.round(setup.minimum), 0, Math.min(max - 5, 150))
  const lock = clamp(Math.round(setup.lock), 20, 40)
  return { max, min, lock }
}

function ramp(t: number) {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

export function conditions(weather: Weather, time: TimeOfDay, seconds: number) {
  const night = time === 'night'
  const dusk = time === 'dusk'
  const snow = weather === 'snow'
  const t = seconds % 74
  const rain =
    weather === 'showers' ? ramp((t - 6) / 10) * ramp((42 - t) / 14) : Number(weather === 'rain')
  // Rain can stop before the surface dries. One fixed step clock drives
  // both views, the AI, spray and the racing line, including across pauses.
  const water = weather === 'showers' ? ramp((t - 8) / 16) * ramp((72 - t) / 38) : rain
  return { night, dusk, snow, rain, water, lights: night || dusk || snow || rain > 0.12 || water > 0.52 }
}
export type Conditions = ReturnType<typeof conditions>
export const lampsOn = (mode: Lamps, sky: Conditions) => (mode === 'auto' ? sky.lights : mode === 'on')

// Each entrant owns a small, bounded set of grip profiles. Reuse the same
// objects in the live physics, AI brake planner and per-driver route overlay.
export function equipment(base: Vehicle, setup: Setup, weather: Weather) {
  const tyre = chooseTyre(setup.tyre, weather)
  const compound = compounds[tyre]
  const { min, max, lock } = limits(base, setup)
  const ratio = Math.max(1, max / (3.6 * base.top))
  const profiles: Vehicle[] = []
  const limit = max / 3.6
  function profile(sky: Conditions) {
    const step = Math.round(sky.water * 24)
    if (!profiles[step]) {
      const [dry, wet, snow] = compound.grip
      const grip = sky.snow ? snow : mix(dry, wet, step / 24)
      if (tyre === 'slick' && grip === 1 && !setup.maximum) return base
      const tune = max > Math.round(base.top * 3.6)
      profiles[step] = {
        ...base,
        grip: base.grip * grip,
        aero: base.aero * grip,
        brake: base.brake * grip,
        launch: base.launch * compound.launch,
        top: setup.maximum ? limit : base.top,
        power: base.power * (tune ? ratio ** 2 : 1) * (tyre === 'sport' ? 1.065 : 1),
        shifts: tune ? base.shifts.map((v) => v * ratio) : base.shifts,
      }
    }
    return profiles[step]
  }
  return {
    tyre,
    limit,
    cruise: min / 3.6,
    lock: (lock * Math.PI) / 180,
    abs: setup.abs !== false,
    tcs: setup.tcs !== false,
    manual: setup.manual === true,
    profile,
  }
}
