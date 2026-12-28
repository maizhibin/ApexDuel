import { circuitFor, circuits } from '../game/circuit.ts'
import { cityOptions } from '../game/city-options.ts'
import { readLivery } from '../game/livery.ts'
import type { Player, Race } from '../game/race.ts'
import {
  chooseTyre,
  compounds,
  factory,
  lampNames,
  limits,
  recommended,
  type Setup,
  timeNames,
  type Weather,
  weatherNames,
} from '../game/setup.ts'
import { defaults, difficulties, type Model, vehicles } from '../game/vehicles.ts'
import { pick, tr } from '../i18n.ts'
import { type CarLiveries, forModel, readCarLiveries, rememberLivery } from './car-liveries.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'

const storage = 'apex.garage.v1'
type Grid = Pick<Race, 'circuit' | 'laps' | 'rules'>

type Garage = Grid & { liveries: [CarLiveries, CarLiveries] }

export function saveSettings({
  circuit,
  laps,
  rules,
  liveries,
}: Grid & Partial<Pick<Garage, 'liveries'>>) {
  try {
    // Keep old garage fields in place. A circuit name survives changes to the
    // order of the track picker. Never serialize samples or live race state.
    const saved = { ...rules, circuit: circuit.name, reversed: circuit.reversed, laps, liveries }
    localStorage.setItem(storage, JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}

export type GridEdit =
  | { kind: 'event'; grid: Grid }
  | { kind: 'layout'; circuit: Grid['circuit'] }
  | { kind: 'mode'; mode: Grid['rules']['mode'] }
  | { kind: 'vehicle'; id: Player; vehicle: Model }
  | { kind: 'garage'; id: Player; vehicle: Model; setup: Setup; global?: boolean }
  | { kind: 'lights'; id: Player; lamps: Setup['lamps'] }

// A running race can outlive a newer selection in another tab. Apply only
// the fields the player confirmed, without changing either live race.
function applyEdit(grid: Garage, edit: GridEdit) {
  const { rules } = grid
  if (edit.kind === 'layout') {
    grid.circuit = edit.circuit
  } else if (edit.kind === 'mode') {
    rules.mode = edit.mode
  } else if (edit.kind === 'lights') {
    rules.setup[edit.id] = { ...rules.setup[edit.id], lamps: edit.lamps }
  } else if (edit.kind === 'vehicle') {
    selectModel(rules, grid.liveries[edit.id], edit.id, edit.vehicle)
  } else if (edit.kind === 'garage') {
    const { id, vehicle, setup } = edit
    rules.vehicles[id] = vehicle
    rules.setup[id] = setup
    rememberLivery(grid.liveries[id], id, vehicle, setup, edit.global === true)
  } else {
    const source = edit.grid.rules
    grid.circuit = edit.grid.circuit
    rules.mode = source.mode
    rules.weather = source.weather
    rules.time = source.time
    if (source.mode === 'trial') return
    if (grid.circuit.series === 'city' && source.city) {
      rules.city = { ...source.city }
      if (source.city.tour) return
    }
    grid.laps = edit.grid.laps
    if (source.mode === 'solo') rules.opponents = source.opponents
    else rules.duelOpponents = source.duelOpponents
    if (source.mode === 'solo' || source.duelOpponents) rules.difficulty = source.difficulty
  }
}

function editKey(edit: GridEdit) {
  if (edit.kind === 'mode' || edit.kind === 'layout') return edit.kind
  if (edit.kind === 'garage' && !edit.global) return edit.kind + edit.id + edit.vehicle
  if (edit.kind !== 'event') return edit.kind + edit.id
  // Trial hides lap count and opponents. A duel without AI hides difficulty.
  // Keep each form's last submission until those fields have been written.
  const { mode, duelOpponents } = edit.grid.rules
  if (mode !== 'trial' && edit.grid.circuit.series === 'city' && edit.grid.rules.city?.tour)
    return 'city-tour'
  return mode === 'duel' && !duelOpponents ? 'duel-no-ai' : mode
}

export function settingsWriter() {
  // Keep at most one unsaved edit per control. If storage becomes writable
  // again, retry in order so a newer headlight switch beats an older setup.
  const pending = new Map<string, GridEdit>()
  return (edit: GridEdit) => {
    const key = editKey(edit)
    pending.delete(key)
    pending.set(key, edit)
    let latest: Garage
    try {
      latest = decodeSettings(localStorage.getItem(storage))
    } catch {
      // Don't replace an unreadable save with a fresh grid.
      return false
    }
    for (const change of pending.values()) applyEdit(latest, change)
    if (!saveSettings(latest)) return false
    pending.clear()
    return true
  }
}

export function loadSettings(): Garage {
  try {
    return decodeSettings(localStorage.getItem(storage))
  } catch {
    return decodeSettings(null)
  }
}

// Only the fields the garage understands may enter a live setup. Old garage
// saves predate driving aids, manual gears and the custom livery controls.
export function readSetup(id: Player, vehicle: Model, value: Setup | undefined): Setup | undefined {
  if (
    !value ||
    typeof value.tyre !== 'string' ||
    typeof value.lamps !== 'string' ||
    !(value.tyre === 'auto' || Object.hasOwn(compounds, value.tyre)) ||
    !Object.hasOwn(lampNames, value.lamps) ||
    ![value.minimum, value.maximum, value.lock].every(Number.isFinite)
  )
    return
  const { min, max, lock } = limits(vehicles[vehicle], value)
  return {
    ...readLivery(id, value),
    tyre: value.tyre,
    lamps: value.lamps,
    abs: value.abs !== false,
    tcs: value.tcs !== false,
    manual: value.manual === true,
    minimum: min,
    maximum: value.maximum ? max : 0,
    lock,
  }
}

export function selectModel(rules: Grid['rules'], book: CarLiveries, id: Player, model: Model) {
  rules.vehicles[id] = model
  const setup = forModel(book, id, model, rules.setup[id])
  rules.setup[id] = readSetup(id, model, setup) ?? factory()
}

function decodeSettings(raw: string | null): Garage {
  const initial: Garage = {
    liveries: [
      { global: false, cars: {} },
      { global: false, cars: {} },
    ],
    circuit: circuits[0],
    laps: 3,
    rules: { ...defaults, vehicles: [...defaults.vehicles], setup: [factory(), factory()] },
  }
  try {
    const saved = JSON.parse(raw ?? 'null')
    if (!saved || typeof saved !== 'object') return initial
    const route = circuits.find((c) => c.name === saved.circuit)
    const city =
      typeof saved.city?.tour === 'boolean'
        ? cityOptions(saved.city.tour ? 'tour' : 'race', saved.city.traffic)
        : undefined
    const model = (id: number): Model => {
      const name = saved.vehicles?.[id]
      return typeof name === 'string' && Object.hasOwn(vehicles, name)
        ? (name as Model)
        : defaults.vehicles[id]
    }
    const setup = (id: Player) => readSetup(id, model(id), saved.setup?.[id]) ?? factory()
    const active: Grid['rules']['setup'] = [setup(0), setup(1)]
    const paints = (id: Player) => readCarLiveries(id, model(id), active[id], saved.liveries?.[id])
    return {
      liveries: [paints(0), paints(1)],
      circuit: route ? circuitFor(route.index, saved.reversed === true) : initial.circuit,
      laps: saved.laps === 1 || saved.laps === 5 ? saved.laps : initial.laps,
      rules: {
        ...(city && { city }),
        mode: saved.mode === 'solo' || saved.mode === 'trial' ? saved.mode : 'duel',
        opponents: saved.opponents === 1 || saved.opponents === 5 ? saved.opponents : defaults.opponents,
        duelOpponents:
          saved.duelOpponents === 2 || saved.duelOpponents === 4
            ? saved.duelOpponents
            : defaults.duelOpponents,
        difficulty:
          typeof saved.difficulty === 'string' && Object.hasOwn(difficulties, saved.difficulty)
            ? saved.difficulty
            : defaults.difficulty,
        vehicles: [model(0), model(1)],
        weather:
          typeof saved.weather === 'string' && Object.hasOwn(weatherNames, saved.weather)
            ? saved.weather
            : defaults.weather,
        time:
          typeof saved.time === 'string' && Object.hasOwn(timeNames, saved.time)
            ? saved.time
            : defaults.time,
        setup: active,
      },
    }
  } catch {
    return initial
  }
}

const surface = {
  clear: tr('干燥路面，适合高速过弯'),
  rain: tr('路面积水，提前刹车'),
  snow: tr('积雪湿滑，轻打方向'),
  showers: tr('阵雨间歇，雨停后路面逐渐变干'),
}
export function forecast(weather: Weather) {
  const compound = compounds[recommended[weather]]
  return `<span style="--rubber:${compound.color}"><b>${compound.code}</b> ${pick('推荐', 'Try ')}${compound.name}</span><small>${surface[weather]}</small>`
}

const ranges = { maximum: tr('最高车速'), minimum: tr('最低巡航'), lock: tr('前轮转角') }
export function tuningPanel(weather: Weather) {
  const tyre = compounds[recommended[weather]]
  return `<div id="tuning" hidden>
    <div class="tune-heading"><strong>${tr('轮胎')}</strong><span>${icon(weather)} ${weatherNames[weather]} ${pick('· 推荐', '· Try ')}${tyre.name}</span>
    <button type="button" data-cmd="reset" title="${tr('恢复默认调校')}">${icon('restart')} ${tr('重置')}</button></div>
    <fieldset aria-label="${tr('轮胎种类')}" class="rubber">
      <label><input name="tyre" type="radio" value="auto"><b>A</b>${tr('自动选胎')}</label>
      ${Object.entries(compounds)
        .map(
          ([key, t]) =>
            `<label style="--rubber:${t.color}"><input name="tyre" type="radio" value="${key}"><b>${t.code}</b>${t.name}</label>`,
        )
        .join('')}
    </fieldset>
    <div class="tyre-info" aria-live="polite"></div>
    <fieldset class="driving-aids" aria-label="${tr('驾驶辅助与换挡')}">
      <label title="${tr('刹车防抱死')}"><b>ABS<span>${tr('防抱死')}</span></b>
        <input type="checkbox" role="switch" name="abs" aria-label="${tr('ABS 防抱死')}" aria-describedby="assist-note">
      </label>
      <label title="${tr('牵引力控制')}"><b>TCS<span>${tr('牵引力')}</span></b>
        <input type="checkbox" role="switch" name="tcs" aria-label="${tr('TCS 牵引力控制')}" aria-describedby="assist-note">
      </label>
      <label class="transmission" title="${tr('关闭时自动换挡')}"><b><i>MT</i><span>${tr('手动')}<em>${pick('挡', '')}</em></span></b>
        <input type="checkbox" role="switch" name="manual" aria-label="${tr('手动换挡')}" aria-describedby="assist-note">
      </label>
      <small id="assist-note" aria-live="polite"></small>
    </fieldset>
    <fieldset class="lamps" aria-label="${tr('头灯模式')}"><legend>${icon('lamp')}${tr('头灯')}</legend>${Object.entries(
      lampNames,
    )
      .map(([key, label]) => `<label><input name="lamps" type="radio" value="${key}">${label}</label>`)
      .join('')}</fieldset>
    ${Object.entries(ranges)
      .map(
        ([key, name]) => `<div class="slider">
      <span id="label-${key}">${name}</span><input type="range" id="${key}" name="${key}" aria-labelledby="label-${key}" ${key === 'minimum' ? 'aria-describedby="cruise-note"' : ''}>
      <output for="${key}"></output></div>`,
      )
      .join('')}
    <small id="cruise-note">${tr('起步后松油门维持最低巡航，刹车解除。')}</small>
  </div>`
}

export function updateTuning(model: Model, weather: Weather, setup: Setup, slot: number) {
  const tune = el('tuning')
  for (const input of tune.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
    input.checked = input.value === (input.name === 'lamps' ? setup.lamps : setup.tyre)
  }
  for (const input of tune.querySelectorAll<HTMLInputElement>('.driving-aids input'))
    input.checked = setup[input.name as 'abs' | 'tcs' | 'manual']
  el('assist-note').textContent = setup.manual
    ? `${tr('升降挡')}　${slot === 0 ? 'E/Q' : 'P/O'}　${tr('手柄 A/B　触屏 +/−')}`
    : setup.abs
      ? setup.tcs
        ? tr('重刹保持转向，出弯抑制空转。')
        : tr('出弯逐渐给油，避免后轮空转。')
      : setup.tcs
        ? tr('车轮抱死时，稍松刹车恢复转向。')
        : tr('抱死松刹车，后轮空转时收油。')
  const tyre = compounds[chooseTyre(setup.tyre, weather)]
  const hint = tune.querySelector('.tyre-info')
  if (hint) hint.textContent = (setup.tyre === 'auto' ? `${tyre.name} · ` : '') + tyre.hint
  const { max, min, lock } = limits(vehicles[model], setup)
  setup.minimum = min
  const range = (name: keyof typeof ranges, value: number, from: number, to: number) => {
    const input = el<HTMLInputElement>(name)
    input.min = String(from)
    input.max = String(to)
    input.value = String(value)
    const label = name === 'lock' ? `${value}°` : value === 0 ? tr('关闭') : `${value} km/h`
    input.setAttribute('aria-valuetext', label)
    input.style.setProperty('--fill', `${((value - from) / (to - from)) * 100}%`)
    const output = input.nextElementSibling
    if (output) output.textContent = label
  }
  range('maximum', max, 80, 360)
  range('minimum', min, 0, Math.min(150, max - 5))
  range('lock', lock, 20, 40)
}
