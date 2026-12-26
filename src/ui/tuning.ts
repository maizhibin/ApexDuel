import {
  chooseTyre,
  compounds,
  factory,
  lampNames,
  limits,
  recommended,
  type Setup,
  type Weather,
  weatherNames,
} from '../game/setup.ts'
import { defaults, type Model, type Rules, vehicles } from '../game/vehicles.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'

const storage = 'apex.garage.v1'
export function saveSettings({ weather, time, setup, vehicles }: Rules) {
  try {
    localStorage.setItem(storage, JSON.stringify({ weather, time, setup, vehicles }))
  } catch {
    // The offline file may have no storage access.
  }
}
export function loadSettings(): Rules {
  try {
    const saved = JSON.parse(localStorage.getItem(storage) ?? 'null')
    if (!saved) return defaults
    const model = (id: number): Model => {
      const name = saved.vehicles?.[id]
      return typeof name === 'string' && Object.hasOwn(vehicles, name)
        ? (name as Model)
        : defaults.vehicles[id]
    }
    const setup = (id: number) => {
      const value: Setup = saved.setup?.[id]
      if (
        !value ||
        typeof value.tyre !== 'string' ||
        typeof value.lamps !== 'string' ||
        !(value.tyre === 'auto' || Object.hasOwn(compounds, value.tyre)) ||
        !Object.hasOwn(lampNames, value.lamps) ||
        ![value.minimum, value.maximum, value.lock].every(Number.isFinite)
      )
        return factory()
      const { min, max, lock } = limits(vehicles[model(id)], value)
      return {
        tyre: value.tyre,
        lamps: value.lamps,
        minimum: min,
        maximum: value.maximum ? max : 0,
        lock,
      }
    }
    return {
      ...defaults,
      vehicles: [model(0), model(1)],
      weather:
        typeof saved.weather === 'string' && Object.hasOwn(weatherNames, saved.weather)
          ? saved.weather
          : 'clear',
      time: saved.time === 'night' ? 'night' : 'day',
      setup: [setup(0), setup(1)],
    }
  } catch {
    return defaults
  }
}

const surface = {
  clear: '干燥路面，适合高速过弯',
  rain: '路面积水，提前刹车',
  snow: '积雪湿滑，轻打方向',
  showers: '阵雨间歇，雨停后路面逐渐变干',
}
export function forecast(weather: Weather) {
  const compound = compounds[recommended[weather]]
  return `<span style="--rubber:${compound.color}"><b>${compound.code}</b> 推荐${compound.name}</span><small>${surface[weather]}</small>`
}

const ranges = { maximum: '最高车速', minimum: '最低巡航', lock: '前轮转角' }
export function tuningPanel(weather: Weather) {
  const tyre = compounds[recommended[weather]]
  return `<div id="tuning" hidden>
    <div class="tune-heading"><strong>轮胎</strong><span>${icon(weather)} ${weatherNames[weather]} · 推荐${tyre.name}</span>
    <button type="button" data-cmd="reset" title="恢复默认调校">${icon('restart')} 重置</button></div>
    <fieldset aria-label="轮胎种类" class="rubber">
      <label><input name="tyre" type="radio" value="auto"><b>A</b>自动选胎</label>
      ${Object.entries(compounds)
        .map(
          ([key, t]) =>
            `<label style="--rubber:${t.color}"><input name="tyre" type="radio" value="${key}"><b>${t.code}</b>${t.name}</label>`,
        )
        .join('')}
    </fieldset>
    <div class="tyre-info" aria-live="polite"></div>
    <fieldset class="lamps" aria-label="头灯模式"><legend>${icon('lamp')}头灯</legend>${Object.entries(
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
    <small id="cruise-note">起步后松油门维持最低巡航，刹车解除。</small>
  </div>`
}

export function setTuning(open: boolean) {
  const btn = el('tune')
  btn.setAttribute('aria-expanded', String(open))
  btn.innerHTML = open ? `${icon('chase')}选择赛车` : `${icon('tune')}轮胎与调校`
  el('modal-title').textContent = open ? '轮胎与调校' : '选择赛车'
  el('tuning').hidden = !open
  const form = el('garage-options')
  form.querySelector('fieldset.models')?.toggleAttribute('hidden', open)
  form.classList.toggle('tuning', open)
  const submit = form.querySelector('.action span')
  if (submit) submit.textContent = open ? '确认调校' : '确认选车'
}

export function updateTuning(model: Model, weather: Weather, setup: Setup) {
  const tune = el('tuning')
  for (const input of tune.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
    input.checked = input.value === (input.name === 'lamps' ? setup.lamps : setup.tyre)
  }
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
    const label = name === 'lock' ? `${value}°` : value === 0 ? '关闭' : `${value} km/h`
    input.setAttribute('aria-valuetext', label)
    input.style.setProperty('--fill', `${((value - from) / (to - from)) * 100}%`)
    const output = input.nextElementSibling
    if (output) output.textContent = label
  }
  range('maximum', max, 80, 360)
  range('minimum', min, 0, Math.min(150, max - 5))
  range('lock', lock, 20, 40)
}
