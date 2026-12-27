import { tr } from '../i18n.ts'
import { type Circuit, clamp, smooth } from './circuit.ts'
import type { TrafficDensity } from './city-traffic.ts'
import { referenceLap } from './medals.ts'
import { factory, type Setup, type TimeOfDay, type Weather } from './setup.ts'

export type Prototype = 'orion' | 'nova'
export type Model =
  | 'm4'
  | 'amg'
  | 'huracan'
  | 'gt3r'
  | 'formula'
  | 'f296'
  | 'm720'
  | 'r8'
  | 'gtr'
  | 'c8'
  | 'vantage'
  | 'mustang'
  | 'rcf'
  | 'lyra'
  | 'vela'
  | Prototype
export type GT = Exclude<Model, 'formula' | Prototype>

export function isPrototype(model: Model): model is Prototype {
  return model === 'orion' || model === 'nova'
}

export function isGT(model: Model): model is GT {
  return model !== 'formula' && !isPrototype(model)
}

export type Difficulty = keyof typeof difficulties

export type Rules = {
  mode: 'duel' | 'solo' | 'trial'
  vehicles: [Model, Model]
  opponents: 1 | 3 | 5
  duelOpponents: 0 | 2 | 4
  difficulty: Difficulty
  weather: Weather
  time: TimeOfDay
  setup: [Setup, Setup]
  city?: { tour: boolean; traffic: TrafficDensity }
}
export const defaults: Rules = {
  mode: 'duel',
  vehicles: ['m4', 'huracan'],
  opponents: 3,
  duelOpponents: 0,
  difficulty: 'adaptive',
  weather: 'clear',
  time: 'day',
  setup: [factory(), factory()],
}
export const difficulties = {
  easy: tr('入门'),
  normal: tr('标准'),
  adaptive: tr('自适应'),
  hard: tr('专业'),
}
export { teams } from './livery.ts'
export const marques: Record<Model, string> = {
  m4: tr('BMW 宝马'),
  amg: tr('奔驰 AMG'),
  huracan: tr('兰博基尼'),
  gt3r: tr('保时捷'),
  formula: tr('方程式'),
  f296: tr('法拉利'),
  m720: tr('迈凯伦'),
  r8: tr('奥迪'),
  gtr: tr('日产'),
  c8: tr('雪佛兰'),
  vantage: tr('阿斯顿·马丁'),
  mustang: tr('福特'),
  rcf: tr('雷克萨斯'),
  lyra: tr('APEX 天琴'),
  vela: tr('APEX 船帆'),
  orion: tr('耐力原型'),
  nova: tr('耐力原型'),
}
export const editions: Record<Model, string> = {
  m4: 'M4 GT3 EVO',
  amg: 'GT3',
  huracan: 'Huracán GT3 EVO2',
  gt3r: '911 GT3 R',
  formula: 'Formula 01',
  f296: '296 GT3',
  m720: '720S GT3 EVO',
  r8: 'R8 LMS GT3',
  gtr: 'GT-R NISMO GT3',
  c8: 'Corvette Z06 GT3.R',
  vantage: 'Vantage GT3',
  mustang: 'Mustang GT3',
  rcf: 'RC F GT3',
  lyra: 'Lyra GT',
  vela: 'Vela GT',
  orion: 'Orion P1',
  nova: 'Nova P1',
}

// Dimensions use metres. These are game balancing parameters, not homologation data.
// Grip is acceleration at zero speed (m/s²), aero adds speed-dependent tyre load.
export type Vehicle = {
  name: string
  short: string
  engine: string
  character: string
  length: number
  width: number
  front: number
  rear: number
  mass: number
  frontWeight: number
  power: number
  launch: number
  grip: number
  aero: number
  brake: number
  top: number
  response: number
  shifts: readonly number[]
  cylinders: 6 | 8 | 10
  redline: number
}
export const vehicles: Record<Model, Vehicle> = {
  m4: {
    name: 'BMW M4 GT3 EVO',
    short: 'BMW M4',
    engine: tr('直列六缸 · 双涡轮'),
    character: tr('平稳易控'),
    length: 5.02,
    width: 2.04,
    front: 1.403,
    rear: 1.514,
    mass: 1320,
    frontWeight: 0.52,
    power: 430,
    launch: 10.1,
    grip: 16.7,
    aero: 0.0029,
    brake: 20.1,
    top: 79.4,
    response: 8.1,
    shifts: [20.5, 31, 42, 54, 66, 79.4],
    cylinders: 6,
    redline: 7600,
  },
  amg: {
    name: 'Mercedes-AMG GT3',
    short: tr('奔驰 AMG'),
    engine: tr('V8 · 自然吸气'),
    character: tr('直道强劲'),
    length: 4.8,
    width: 2.05,
    front: 1.33,
    rear: 1.3,
    mass: 1335,
    frontWeight: 0.5,
    power: 444,
    launch: 10.5,
    grip: 16.15,
    aero: 0.0027,
    brake: 19.6,
    top: 81.1,
    response: 7.8,
    shifts: [21, 32, 43, 55, 68, 81.1],
    cylinders: 8,
    redline: 7400,
  },
  huracan: {
    name: 'Lamborghini Huracán GT3 EVO2',
    short: tr('兰博基尼'),
    engine: tr('V10 · 自然吸气'),
    character: tr('入弯敏捷'),
    length: 4.61,
    width: 2.04,
    front: 1.3,
    rear: 1.32,
    mass: 1270,
    frontWeight: 0.43,
    power: 414,
    launch: 10.8,
    grip: 17.3,
    aero: 0.0032,
    brake: 19.5,
    top: 78.8,
    response: 10.6,
    shifts: [19.9, 30.5, 41.5, 53, 65.5, 78.8],
    cylinders: 10,
    redline: 8700,
  },
  gt3r: {
    name: 'Porsche 911 GT3 R',
    short: tr('保时捷 911'),
    engine: tr('水平对置六缸 · 自然吸气'),
    character: tr('出弯迅猛'),
    length: 4.62,
    width: 2.05,
    front: 1.26,
    rear: 1.247,
    mass: 1290,
    frontWeight: 0.39,
    power: 425,
    launch: 11.4,
    grip: 16.9,
    aero: 0.003,
    brake: 20.6,
    top: 79.1,
    response: 9.2,
    shifts: [20, 31.4, 42.2, 54.5, 66.7, 79.1],
    cylinders: 6,
    redline: 9200,
  },
  formula: {
    name: 'APEX Formula 01',
    short: tr('方程式'),
    engine: tr('V6 · 涡轮混动'),
    character: tr('高下压力'),
    length: 5.04,
    width: 2.13,
    front: 1.55,
    rear: 1.64,
    mass: 810,
    frontWeight: 0.455,
    power: 625,
    launch: 14.3,
    grip: 21.4,
    aero: 0.00545,
    brake: 26.7,
    top: 87.5,
    response: 11.2,
    shifts: [19, 29, 40, 51, 63, 75, 87.5],
    cylinders: 6,
    redline: 13500,
  },
  f296: {
    name: 'Ferrari 296 GT3',
    short: tr('法拉利 296'),
    engine: tr('V6 · 双涡轮'),
    character: tr('轻盈灵活'),
    length: 4.66,
    width: 2.05,
    front: 1.365,
    rear: 1.352,
    mass: 1260,
    frontWeight: 0.426,
    power: 419,
    launch: 11.04,
    grip: 17.18,
    aero: 0.00313,
    brake: 20.35,
    top: 79.5,
    response: 10.2,
    shifts: [20.2, 30.8, 41.2, 53.7, 66.2, 79.5],
    cylinders: 6,
    redline: 8250,
  },
  m720: {
    name: 'McLaren 720S GT3 EVO',
    short: tr('迈凯伦 720S'),
    engine: tr('V8 · 双涡轮'),
    character: tr('高速贴地'),
    length: 4.72,
    width: 2.03,
    front: 1.346,
    rear: 1.332,
    mass: 1280,
    frontWeight: 0.418,
    power: 427,
    launch: 10.92,
    grip: 16.82,
    aero: 0.00345,
    brake: 19.95,
    top: 80.3,
    response: 9.8,
    shifts: [20.7, 31.6, 42.4, 54.2, 67, 80.3],
    cylinders: 8,
    redline: 8400,
  },
  r8: {
    name: 'Audi R8 LMS GT3',
    short: tr('奥迪 R8'),
    engine: tr('V10 · 自然吸气'),
    character: tr('转向精准'),
    length: 4.59,
    width: 2.02,
    front: 1.297,
    rear: 1.35,
    mass: 1285,
    frontWeight: 0.446,
    power: 420,
    launch: 10.68,
    grip: 17.05,
    aero: 0.00304,
    brake: 20.15,
    top: 79.3,
    response: 9.95,
    shifts: [19.8, 30.9, 42.5, 54, 65.9, 79.3],
    cylinders: 10,
    redline: 8550,
  },
  gtr: {
    name: 'Nissan GT-R NISMO GT3',
    short: tr('日产 GT-R'),
    engine: tr('V6 · 双涡轮'),
    character: tr('制动稳定'),
    length: 4.91,
    width: 2.06,
    front: 1.378,
    rear: 1.415,
    mass: 1340,
    frontWeight: 0.531,
    power: 448,
    launch: 10.2,
    grip: 17.02,
    aero: 0.00283,
    brake: 21,
    top: 80.1,
    response: 8.35,
    shifts: [20.3, 31.1, 42.3, 54.1, 67.4, 80.1],
    cylinders: 6,
    redline: 7550,
  },
  c8: {
    name: 'Corvette Z06 GT3.R',
    short: tr('科尔维特 C8'),
    engine: tr('V8 · 自然吸气'),
    character: tr('低速爆发'),
    length: 4.71,
    width: 2.069,
    front: 1.303,
    rear: 1.42,
    mass: 1305,
    frontWeight: 0.404,
    power: 434,
    launch: 11.25,
    grip: 16.78,
    aero: 0.00296,
    brake: 20.05,
    top: 79.7,
    response: 9.4,
    shifts: [21.3, 31.3, 42, 53.2, 66.5, 79.7],
    cylinders: 8,
    redline: 8500,
  },
  vantage: {
    name: 'Aston Martin Vantage GT3',
    short: 'Vantage',
    engine: tr('V8 · 双涡轮'),
    character: tr('弯中均衡'),
    length: 4.76,
    width: 2.041,
    front: 1.361,
    rear: 1.347,
    mass: 1315,
    frontWeight: 0.492,
    power: 431,
    launch: 10.36,
    grip: 16.94,
    aero: 0.00309,
    brake: 20.45,
    top: 80,
    response: 8.7,
    shifts: [20.5, 31.2, 42.1, 54.3, 67.1, 80],
    cylinders: 8,
    redline: 7290,
  },
  mustang: {
    name: 'Ford Mustang GT3',
    short: tr('福特 Mustang'),
    engine: tr('V8 · 自然吸气'),
    character: tr('长直道冲刺'),
    length: 4.98,
    width: 2.07,
    front: 1.371,
    rear: 1.382,
    mass: 1330,
    frontWeight: 0.509,
    power: 449,
    launch: 10.44,
    grip: 15.98,
    aero: 0.00258,
    brake: 19.45,
    top: 82.1,
    response: 7.65,
    shifts: [21.6, 32.8, 44.2, 56.3, 69, 82.1],
    cylinders: 8,
    redline: 7900,
  },
  rcf: {
    name: 'Lexus RC F GT3',
    short: tr('雷克萨斯 RC F'),
    engine: tr('V8 · 自然吸气'),
    character: tr('循迹平顺'),
    length: 4.85,
    width: 2.018,
    front: 1.351,
    rear: 1.397,
    mass: 1327,
    frontWeight: 0.519,
    power: 432,
    launch: 10.07,
    grip: 16.62,
    aero: 0.00303,
    brake: 20.55,
    top: 80.45,
    response: 8.02,
    shifts: [21.3, 32.1, 43.3, 55.1, 67.6, 80.45],
    cylinders: 8,
    redline: 7800,
  },
  lyra: {
    name: 'APEX Lyra GT',
    short: 'Lyra GT',
    engine: tr('前中置 V8 · 自然吸气'),
    character: tr('制动平稳'),
    length: 4.92,
    width: 2.06,
    front: 1.422,
    rear: 1.392,
    mass: 1320,
    frontWeight: 0.503,
    power: 446,
    launch: 10.53,
    grip: 17.27,
    aero: 0.00284,
    brake: 21.2,
    top: 81.7,
    response: 8.2,
    shifts: [22, 33.4, 44.5, 56, 68.9, 81.7],
    cylinders: 8,
    redline: 8150,
  },
  vela: {
    name: 'APEX Vela GT',
    short: 'Vela GT',
    engine: tr('中置 V6 · 双涡轮'),
    character: tr('转向灵活'),
    length: 4.52,
    width: 2.025,
    front: 1.286,
    rear: 1.289,
    mass: 1268,
    frontWeight: 0.427,
    power: 416,
    launch: 11.16,
    grip: 17.03,
    aero: 0.00339,
    brake: 20.1,
    top: 78.2,
    response: 10.8,
    shifts: [18.9, 29.2, 39.8, 51.2, 64, 78.2],
    cylinders: 6,
    redline: 8670,
  },
  orion: {
    name: 'APEX Orion P1',
    short: 'Orion P1',
    engine: tr('原型车 · V8 双涡轮'),
    character: tr('长尾低阻'),
    length: 5.18,
    width: 2.04,
    front: 1.487,
    rear: 1.536,
    mass: 1050,
    frontWeight: 0.454,
    power: 519,
    launch: 12.55,
    grip: 18.71,
    aero: 0.00387,
    brake: 23.4,
    top: 89,
    response: 9.45,
    shifts: [21, 32.5, 43.9, 55.2, 66.8, 77.9, 89],
    cylinders: 8,
    redline: 8440,
  },
  nova: {
    name: 'APEX Nova P1',
    short: 'Nova P1',
    engine: tr('原型车 · V6 涡轮混动'),
    character: tr('高速过弯'),
    length: 5.02,
    width: 2.01,
    front: 1.517,
    rear: 1.419,
    mass: 1030,
    frontWeight: 0.436,
    power: 506,
    launch: 13.2,
    grip: 19.31,
    aero: 0.00452,
    brake: 24.1,
    top: 85,
    response: 10.45,
    shifts: [20.2, 30.6, 41.3, 51.5, 62.3, 73.6, 85],
    cylinders: 6,
    redline: 9480,
  },
}

export const garage = Object.keys(vehicles) as Model[]

// Add a row at a time. Each column matches the human driver's class.
export function startingField(rules: Rules, circuit?: Circuit) {
  if (rules.mode === 'trial') return [rules.vehicles[0]]
  const single = rules.mode === 'solo'
  const players = rules.vehicles.slice(0, single ? 1 : 2)
  const count = single ? rules.opponents : rules.duelOpponents
  // Rotate the grid with the selected GT so every model can appear as a rival.
  const gt = garage.filter(isGT)
  const start = gt.findIndex((model) => players.includes(model)) + 1
  const others = [...gt.slice(start), ...gt.slice(0, start)].filter((model) => !players.includes(model))
  // With only one GT rival the next garage entry can be a poor match
  // for the circuit. Aim for a factory lap about 1% quicker, before lights out.
  if (
    circuit &&
    single &&
    count === 1 &&
    isGT(players[0]) &&
    (rules.difficulty === 'adaptive' || rules.difficulty === 'hard')
  ) {
    const lap = (model: Model) => referenceLap(circuit, model, rules.weather)
    const target = lap(players[0]) * 0.99
    others.sort((a, b) => Math.abs(lap(a) - target) - Math.abs(lap(b) - target))
  }
  let next = 0
  const rivals = Array.from({ length: count }, (_, i) => {
    const player = players[i % players.length]
    if (player === 'formula') return player
    if (isPrototype(player)) {
      // The two P1s alternate by row, starting with the other prototype.
      if (Math.floor(i / players.length) % 2) return player
      return player === 'orion' ? 'nova' : 'orion'
    }
    return others[next++ % others.length]
  })
  return [...players, ...rivals]
}

export const tyreGrip = (spec: Vehicle, speedSquared: number) => spec.grip + spec.aero * speedSquared
export const brakeForce = (spec: Vehicle, speedSquared: number) => spec.brake + 0.0021 * speedSquared

export function speedInBend(spec: Vehicle, curvature: number, utilization = 1, ceiling = spec.top) {
  const k = Math.abs(curvature) - utilization * spec.aero
  return k <= 0 ? ceiling : Math.min(ceiling, Math.sqrt((spec.grip * utilization) / k))
}

export function gearIndex(spec: Vehicle, speed: number, current = 0) {
  // Leave a small downshift deadband. The torque cut on an upshift can
  // otherwise drop road speed below the same threshold on the next tick.
  if (current > 0 && speed >= spec.shifts[current - 1] * 0.964 && speed < spec.shifts[current])
    return current
  for (let i = 0; i < spec.shifts.length - 1; i++) if (speed < spec.shifts[i]) return i
  return spec.shifts.length - 1
}

export const idleRevs = 0.18
export const launchRevs = (rpm: number, throttle: number, dt: number) =>
  smooth(rpm, idleRevs + 0.39 * throttle, 11, dt)

export function revs(spec: Vehicle, speed: number, index: number) {
  const start = index === 0 ? 0 : spec.shifts[index - 1]
  const base = index === 0 ? idleRevs : 0.61 + index * 0.022
  return base + (1 - base) * clamp((speed - start) / (spec.shifts[index] - start), 0, 1)
}
