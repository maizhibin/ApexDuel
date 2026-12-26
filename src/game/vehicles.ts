import { clamp, smooth } from './circuit.ts'
import { factory, type Setup, type TimeOfDay, type Weather } from './setup.ts'

export type Model = 'm4' | 'amg' | 'huracan' | 'gt3r' | 'formula'
export type Difficulty = 'easy' | 'normal' | 'hard'

export type Rules = {
  mode: 'duel' | 'solo'
  vehicles: [Model, Model]
  opponents: 1 | 3 | 5
  duelOpponents: 0 | 2 | 4
  difficulty: Difficulty
  weather: Weather
  time: TimeOfDay
  setup: [Setup, Setup]
}
export const defaults: Rules = {
  mode: 'duel',
  vehicles: ['m4', 'huracan'],
  opponents: 3,
  duelOpponents: 0,
  difficulty: 'normal',
  weather: 'clear',
  time: 'day',
  setup: [factory(), factory()],
}
export const difficulties = { easy: '入门', normal: '标准', hard: '专业' }
export const teams = [
  { paint: '#f50916', accent: '#ff5730', shade: '#94001a', name: 'BLAZE', color: '#f32b3c' },
  { paint: '#0350ff', accent: '#19cfff', shade: '#003295', name: 'FROST', color: '#1477ff' },
  { paint: '#e8ebf1', accent: '#00e4c0', shade: '#424c61', name: 'SILVER', color: '#30bdaf' },
  { paint: '#83ed13', accent: '#eaff13', shade: '#204d04', name: 'VIPER', color: '#83c324' },
  { paint: '#ff7405', accent: '#ffdc13', shade: '#a62704', name: 'EMBER', color: '#ff8e19' },
  { paint: '#901ddf', accent: '#ff43a7', shade: '#4c0084', name: 'PULSE', color: '#b75ae9' },
]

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
    engine: '直列六缸 · 双涡轮',
    character: '平稳易控',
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
    short: '奔驰 AMG',
    engine: 'V8 · 自然吸气',
    character: '直道强劲',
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
    short: '兰博基尼',
    engine: 'V10 · 自然吸气',
    character: '入弯敏捷',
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
    short: '保时捷 911',
    engine: '水平对置六缸 · 自然吸气',
    character: '出弯迅猛',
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
    short: '方程式',
    engine: 'V6 · 涡轮混动',
    character: '高下压力',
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
}

export const garage = Object.keys(vehicles) as Model[]

// Add a row at a time to a split-screen race. A mixed GT/Formula duel
// gets a rival from each class in each row.
export function startingField(rules: Rules) {
  const single = rules.mode === 'solo'
  const players = rules.vehicles.slice(0, single ? 1 : 2)
  const count = single ? rules.opponents : rules.duelOpponents
  const gt = garage.filter((model) => model !== 'formula')
  const others = [
    ...gt.filter((model) => !players.includes(model)),
    ...gt.filter((model) => players.includes(model)),
  ]
  let next = 0
  const rivals = Array.from({ length: count }, (_, i) =>
    players[i % players.length] === 'formula' ? 'formula' : others[next++ % others.length],
  )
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
