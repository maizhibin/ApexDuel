import { type CameraMode, cameraNames, nextCamera } from '../game/camera.ts'
import { type Circuit, clamp, type Point } from '../game/circuit.ts'
import { followsRoute } from '../game/city-drive.ts'
import { approachSignal } from '../game/city-signals.ts'
import { type Championship, calendar } from '../game/cup.ts'
import { shiftCue } from '../game/gearbox.ts'
import { numberText, patterns } from '../game/livery.ts'
import {
  type Car,
  type Controls,
  finishDeadline,
  formatTime,
  gear,
  type Player,
  type Race,
  standings,
} from '../game/race.ts'
import { type Cue, racingLine, turnCue } from '../game/racing-line.ts'
import { assistLabel, compounds, timeNames, weatherNames } from '../game/setup.ts'
import { ghostPose } from '../game/trial.ts'
import { difficulties, teams } from '../game/vehicles.ts'
import { english, finishPlace, lapCount, pick, tr, trackText } from '../i18n.ts'
import { cityEntry, cityMap, mapTitle, roadName, sightseeing, tourTitle, trafficLabel } from './city.ts'
import { type Icon, icon } from './icons.ts'
import { bindSpotter, sideSignals } from './spotter.ts'
import { mapHeading } from './street-map.ts'
import { duelTied, timingTower } from './tower.ts'
import { timingHUD } from './trial-panel.ts'

export function el<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element ${id}`)
  return node as T
}

function text(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value
}

export function setIcon(button: HTMLElement, name: Icon, label: string) {
  button.innerHTML = icon(name)
  button.title = label
  button.setAttribute('aria-label', label)
}

export function mapPath(c: Circuit, count = 0) {
  if (c.series === 'city') return cityMap(c, count)
  const stride = Math.max(5, Math.floor(c.samples.length / 1500))
  const project = c.project ?? (({ x, z }: Point) => [-z, x])
  const points = c.samples.filter((_, index) => index % stride === 0).map(project)
  const minX = Math.min(...points.map((p) => p[0]))
  const maxX = Math.max(...points.map((p) => p[0]))
  const minY = Math.min(...points.map((p) => p[1]))
  const maxY = Math.max(...points.map((p) => p[1]))
  // The inverse circuit rotates the world to face down the grid. Undo
  // that rotation on the map so the start arrow and dots change direction
  // while landmarks stay put.
  const sign = c.reversed ? -1 : 1
  const scale = sign * Math.min(154 / (maxX - minX), 102 / (maxY - minY))
  function screen([x, y]: number[]) {
    return [88 + (x - (maxX + minX) / 2) * scale, 62 + (y - (minY + maxY) / 2) * scale]
  }
  function pos(distance: number, offset = 0) {
    return screen(project(c.at(distance, offset)))
  }
  const path = points
    .map((p) =>
      screen(p)
        .map((v) => v.toFixed(1))
        .join(' '),
    )
    .join('L')
  const [x, y] = pos(0)
  const [dx, dy] = project({ x: 0, z: -1 })
  const origin = `translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}) scale(${sign})`
  const width = c.length > 10000 ? 2.4 : c.country ? (count ? 3.1 : 4.2) : count ? 5.5 : 8
  const svg = `<svg class="circuit" viewBox="0 0 176 124" aria-hidden="true">
    <path d="M${path}Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="${width}"/>
    ${
      count
        ? `<path transform="${origin}" d="M0 -7v14" stroke="var(--yellow)" stroke-width="4"/>
    ${Array.from({ length: count }, (_, i) => count - 1 - i)
      .map(
        (i) =>
          `<circle id="dot-${i}" style="fill:${teams[i].color}" r="${i === 0 || count === 2 ? 7 : 5.4}"/>`,
      )
      .join('')}`
        : `<g transform="${origin}"><path class="map-origin" d="M0 -6 V6 M4 -5 L10 0 L4 5" fill="none" stroke="var(--yellow)" stroke-width="3"/></g>`
    }</svg>`
  return { svg, pos }
}

const actions = ['left', 'right', 'brake', 'gas'] as const
const labels = [tr('向左'), tr('向右'), tr('刹车或倒车'), tr('加速')]

export function keySet(id: Player, clickable = true) {
  const keyboard = ['A', 'D', 'S', 'W']
  const buttons = actions.map((action, i) => {
    const symbol = id === 0 ? keyboard[i] : icon(action)
    if (!clickable) return `<kbd class="key ${action}">${symbol}</kbd>`
    const pedal = action === 'brake' ? tr('刹车') : action === 'gas' ? tr('油门') : ''
    return `<button type="button" tabindex="-1" class="key ${action}" data-action="${action}" aria-label="P${id + 1} ${labels[i]}">
      <span class="kbd">${symbol}</span>${pedal ? `<span class="pedal-label">${pedal}</span>` : ''}</button>`
  })
  if (!clickable) return `<div class="keys">${buttons.join('')}</div>`
  return `<div class="keys" data-id="${id}">
    <button type="button" class="pad-hint" aria-label="P${id + 1} ${tr('操控设置')}" aria-haspopup="dialog">${icon('pad')}<span></span><b>LT</b>${tr('刹车')}<b>RT</b>${tr('油门')}</button>
    <div class="joystick" role="slider" tabindex="-1" aria-label="P${id + 1} ${tr('转向摇杆')}" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0">
      <span>${icon('wheel')}</span>
    </div>
    ${buttons[0]}${buttons[1]}
    <div class="paddles">
      <button type="button" tabindex="-1" data-shift="down" aria-label="P${id + 1} ${tr('降挡')}">−</button>
      <button type="button" tabindex="-1" data-shift="up" aria-label="P${id + 1} ${tr('升挡')}">+</button>
    </div>
    <div class="pedals">${buttons[2]}${buttons[3]}</div>
  </div>`
}
function playerPanel(id: Player) {
  return `<section class="player p${id + 1}" id="panel-${id}" aria-label="${tr('玩家')} ${id + 1}">
    <div class="top-info">
      <button type="button" class="car-pick" id="garage-${id}" aria-haspopup="dialog">
        <strong class="tag">P${id + 1}</strong>
        <span class="car-name"></span><span class="change-car">${tr('车库')}</span>${icon('more')}
      </button>
      <div class="lap-box">
        <i class="lap-progress" aria-hidden="true"></i>
        <strong class="tag">P${id + 1}</strong>
        <div class="lap"><span class="lap-label">LAP</span><b class="current">1</b><span class="slash">/</span><b class="total">3</b></div>
      </div>
      <button type="button" class="camera-switch" id="camera-${id}"></button>
      <button type="button" class="rear-view" id="rear-${id}" tabindex="-1" aria-label="P${id + 1} ${pick('按住后视', 'Hold for rear view')}" aria-keyshortcuts="${id ? 'N' : 'V'}">${icon('rear')}<span>${pick('后视', 'Rear')}</span></button>
      <div class="setup-tag" hidden><span class="tyre-badge"></span><span class="lamp-indicator" hidden>${icon('lamp')}</span><span class="aid-badge"></span></div>
      <div class="clock"><button type="button" id="lamp-${id}" class="light-toggle" aria-label="P${id + 1} ${tr('头灯')}" aria-keyshortcuts="${id === 0 ? 'H' : 'J'}">${icon('lamp')}</button><time>00:00.000</time></div>
      ${id === 0 ? `<button type="button" id="ai-settings" aria-haspopup="dialog">${icon('tune')}<span></span>${icon('more')}</button>` : ''}
    </div>
    <div class="mirror-space" id="mirror-${id}" aria-hidden="true"></div>
    <div class="position" hidden><span></span><b class="close-clock" role="timer" hidden></b></div>
    ${
      id === 0
        ? `<div id="order" hidden></div>
      <div id="trial-timing" hidden>
        <div class="best-caption"><b>${tr('最佳')}</b><span class="best-time"></span><span class="ghost-flag">${icon('ghost')}</span></div>
        <strong class="delta"></strong><div class="sector-strip"><i></i><i></i><i></i></div>
        <div class="hud-medal"></div>
      </div>`
        : ''
    }
    <div class="turn" hidden></div>
    <div class="speedo">
      <div class="readout"><b class="speed">0</b><span class="unit">KM/H</span><strong class="gear">N</strong></div>
      <div class="revs">${'<i></i>'.repeat(20)}</div>
      <div class="pedal-meter" aria-hidden="true"><b>LT</b><i></i><i></i><b>RT</b></div>
    </div>
    ${keySet(id)}
    <div class="feedback" hidden></div>
  </section>`
}

export function setCamera(id: Player, mode: CameraMode) {
  const button = el(`camera-${id}`)
  const key = id === 0 ? 'C' : 'M'
  const next = nextCamera(mode)
  const to = cameraNames[next]
  el(`panel-${id}`).dataset.view = mode
  button.innerHTML = `${icon(next === 'cockpit' ? 'wheel' : next)}<span>${to}${!english && to.length < 3 ? `<b>${tr('视角')}</b>` : ''}</span><kbd>${el(`panel-${id}`).dataset.input === 'pad' ? 'Y' : key}</kbd>`
  button.title = `P${id + 1} ${pick('切换至', 'Switch to ')}${to}${pick('视角 (', ' (')}${key} ${pick('/ 手柄 Y) · 当前', '/ Y) · Now ')}${cameraNames[mode]}`
  button.setAttribute('aria-keyshortcuts', key)
  button.setAttribute('aria-label', button.title)
}

function playerNodes(id: Player) {
  const panel = el(`panel-${id}`)
  const find = (selector: string) => panel.querySelector(selector) as HTMLElement
  return {
    panel,
    signals: sideSignals(panel),
    current: find('.current'),
    progress: find('.lap-progress'),
    total: find('.total'),
    time: find('time'),
    position: find('.position'),
    place: find('.position span'),
    gate: find('.close-clock'),
    speed: find('.speed'),
    gear: find('.gear'),
    feedback: find('.feedback'),
    assist: '',
    assistUntil: 0,
    warning: false,
    lamps: find('.lamp-indicator'),
    toggle: find('.light-toggle'),
    tag: find('.setup-tag'),
    tyre: find('.tyre-badge'),
    aids: find('.aid-badge'),
    turn: find('.turn'),
    cue: 'clear' as Cue,
    bars: [...panel.querySelectorAll('.revs i')],
    meter: find('.pedal-meter'),
    pedal: 0,
  }
}
type Panel = ReturnType<typeof playerNodes>

function shiftMessage(panel: HTMLElement, cue: ReturnType<typeof shiftCue>, id: number) {
  if (!cue) return ''
  if (cue === 'blocked') return tr('降挡保护')
  const pad = panel.dataset.input === 'pad'
  const mapped = pad && panel.hasAttribute('data-calibrated')
  const touch = panel.hasAttribute('data-virtual')
  if (cue === 'down')
    return `↓ ${touch ? '−' : mapped ? tr('返回') : pad ? 'B' : id ? 'O' : 'Q'} ${tr('降挡')}`
  const up = touch ? '+' : mapped ? tr('确认') : pad ? 'A' : id ? 'P' : 'E'
  return cue === 'cut' ? `${tr('限转 ·')} ${up} ${tr('升挡')}` : `↑ ${up} ${tr('升挡')}`
}

function info(panel: Panel, car: Car, race: Race, keys: Controls, ranked: Car[]) {
  panel.signals(race, car)
  const placeIndex = ranked.indexOf(car)
  const opponent = ranked[placeIndex === 0 ? 1 : placeIndex - 1]
  const s = Math.abs(car.speed)
  const kmh = Math.round(s * 3.6)
  const racing = race.phase === 'racing'
  const selected = gear(car.speed, car.spec, car.gearIndex, car.kit.manual)
  const cue = car.kit.manual && racing && car.finish === null ? shiftCue(car) : ''
  if (panel.gear.dataset.advice !== cue) panel.gear.dataset.advice = cue
  // Repeat the readout while a rotated wheel can obscure the fixed dash.
  panel.panel.classList.toggle(
    'cornering',
    Math.abs(car.rack) > 0.014 ||
      !!keys.rear ||
      Math.abs(keys.lookX ?? 0) + Math.abs(keys.lookY ?? 0) > 0.15,
  )
  text(panel.speed, String(kmh))
  text(panel.gear, selected)
  if (panel.panel.dataset.input === 'pad') {
    const pedal = car.finish === null ? Math.round(car.pedal * 100) : 0
    if (panel.pedal !== pedal) {
      panel.pedal = pedal
      panel.meter.style.setProperty('--brake', String(Math.max(-pedal, 0) / 100))
      panel.meter.style.setProperty('--gas', String(Math.max(pedal, 0) / 100))
    }
    panel.meter.classList.toggle('abs', pedal < 0 && car.abs > 0.1)
    panel.meter.classList.toggle('tc', pedal > 0 && car.tc > 0.12)
  }
  if (panel.toggle.getAttribute('aria-pressed') !== String(car.lights)) {
    panel.lamps.hidden = !car.lights
    panel.toggle.setAttribute('aria-pressed', String(car.lights))
    panel.toggle.title = `${car.lights ? pick('关闭头灯', 'Turn lights off') : pick('开启头灯', 'Turn lights on')} (${car.id === 0 ? 'H' : 'J'})`
  }
  panel.tag.hidden =
    race.phase !== 'grid' ||
    (!car.lights &&
      !car.kit.manual &&
      car.kit.abs &&
      car.kit.tcs &&
      car.kit.tyre === 'slick' &&
      race.rules.weather === 'clear')
  text(
    panel.current,
    car.street
      ? (car.street.travel / 1000).toFixed(2)
      : String(Math.min(car.lapTimes.length + 1, race.laps)),
  )
  const progress =
    car.finish === null ? clamp(car.distance / race.circuit.length - car.lapTimes.length, 0, 1) : 1
  if (racing) panel.progress.style.transform = `scaleX(${progress.toFixed(3)})`
  text(panel.total, car.street ? 'km' : race.trial ? '∞' : String(race.laps))
  text(panel.time, formatTime(car.finish ?? race.elapsed - (race.trial?.lapStart ?? 0)))
  const n = Math.round(2 + car.rpm * 18)
  for (const [i, bar] of panel.bars.entries()) bar.classList.toggle('lit', i < n)
  panel.position.hidden = !racing || !!race.trial
  const gap = opponent ? car.distance - opponent.distance : 0
  const delta = Math.abs(gap)
  const place =
    race.cars.length > race.humans
      ? english
        ? `P${placeIndex + 1} / ${ranked.length}`
        : `第 ${placeIndex + 1} / ${ranked.length} 名`
      : duelTied(race)
        ? tr('并列')
        : `${finishPlace(placeIndex + 1)}${delta > 1 ? ` · ${Math.round(delta)} m` : ''}`
  const street = race.circuit.series === 'city' ? roadName(car, race.circuit) : ''
  const near = race.tour ? sightseeing(car, race.circuit) : ''
  const closing = racing && race.firstFinish !== null && car.finish === null
  panel.gate.hidden = !closing
  if (closing) {
    const left = Math.ceil((finishDeadline(race) - race.elapsed) * 10) / 10
    panel.gate.classList.toggle('urgent', left <= 5)
    text(panel.gate, `${tr('距离关门')} ${left.toFixed(1)} s`)
  } else if (panel.gate.textContent) text(panel.gate, '')
  text(
    panel.place,
    race.tour ? street + (near ? ` · ${near}` : '') : place + (street && !closing ? ` · ${street}` : ''),
  )
  let notice = ''
  const change = shiftMessage(panel.panel, cue, car.id)
  if (!racing) panel.assistUntil = 0
  else {
    // A short intervention, especially on launch, can last less than one
    // visible shift light. Hold it on the same clock as the simulation.
    const lock = Math.max(car.frontLock, car.rearLock) > 0.24
    const spin = car.wheelspin > 0.17 || (car.wheelspin > 0.08 && Math.abs(car.slip) > 1.5)
    let intervention = ''
    if (lock) intervention = tr('抱死 · 松刹车')
    else if (spin) intervention = tr('空转 · 收油')
    else if (car.abs > 0.1) intervention = tr('ABS 介入')
    else if (car.tc > 0.12) intervention = tr('TCS 介入')
    else if (
      car.draft > 0.36 &&
      car.pedal > 0 &&
      (race.elapsed >= panel.assistUntil || panel.assist === tr('尾流跟车'))
    )
      intervention = tr('尾流跟车')
    if (intervention) {
      panel.assist = intervention
      panel.assistUntil = race.elapsed + 0.4
      panel.warning = lock || spin
    }
    if (car.finish !== null)
      notice =
        placeIndex === 0
          ? tr('率先冲线！')
          : english
            ? `Finished P${placeIndex + 1}`
            : `第 ${placeIndex + 1} 名冲线`
    else if (car.speed < -0.45) notice = tr('正在倒车')
    else if (!car.street && car.speed > 0.45 && Math.cos(car.yaw) < -0.4)
      notice = pick('逆向行驶', 'Wrong way')
    else if (cue === 'blocked' || cue === 'cut') notice = change
    else if (car.lastCrossing > 0 && race.elapsed - car.lastCrossing < 2.7) {
      const label = english ? `Lap ${car.lapTimes.length}` : `第 ${car.lapTimes.length} 圈`
      const best =
        race.trial?.bestLap === car.lapTimes.length ? pick(' · 本次最佳', ' · Session best') : ''
      notice = `${label}  ${formatTime(car.lapTimes.at(-1) ?? 0)}${best}`
    } else if (change && !(panel.warning && race.elapsed < panel.assistUntil)) notice = change
    else if (race.elapsed < panel.assistUntil) notice = panel.assist
    else if (car.cruising && !keys.gas && car.speed < car.kit.cruise + 0.4)
      notice = `${tr('巡航')}  ${Math.round(car.kit.cruise * 3.6)} km/h`
  }
  const parked = !!(racing && car.street?.lookout && !notice)
  if (parked) notice = pick('踩油门继续巡游', 'Accelerate to drive')
  panel.feedback.classList.toggle('parked', parked)
  const assist = !!notice && notice === panel.assist
  const advice = change && notice === change ? cue : ''
  if (panel.feedback.dataset.advice !== advice) panel.feedback.dataset.advice = advice
  panel.feedback.classList.toggle('assist', assist)
  panel.feedback.classList.toggle('warning', assist && panel.warning)
  panel.feedback.hidden = !notice
  text(panel.feedback, notice)
  let direction = ''
  const signal = racing ? approachSignal(race, car) : undefined
  panel.turn.classList.toggle('signal', !!signal)
  if (keys.rear && race.phase !== 'finished') {
    direction = pick('后视', 'Rear view')
    panel.turn.classList.remove('right', 'slow', 'brake', 'signal')
    panel.cue = 'clear'
  } else if (signal) {
    const red = signal.lamp === 'red'
    direction = `${red ? pick('红灯', 'Red') : pick('黄灯', 'Amber')} · ${signal.seconds} s`
    panel.turn.classList.toggle('slow', !red)
    panel.turn.classList.toggle('brake', red)
    panel.turn.classList.remove('right')
    panel.cue = 'clear'
  } else if (racing && car.finish === null && car.speed > 6 && followsRoute(race.circuit, car)) {
    const remaining = race.tour ? Infinity : race.laps * race.circuit.length - car.distance
    const look = Math.min(remaining, clamp(s * 0.68 + (s * s) / (1.56 * car.spec.brake), 28, 230))
    for (let d = 5; d <= look; d += 6) {
      const curve = race.circuit.at(car.distance + d).bend
      if (Math.abs(curve) < 0.004) continue
      const { urgency } = racingLine(race.circuit).forCar(car, remaining)
      panel.cue = turnCue(urgency, panel.cue)
      const brake = panel.cue === 'brake'
      const lift = panel.cue === 'lift'
      direction = `${curve > 0 ? tr('右弯') : tr('左弯')}${brake ? ` ${tr('· 刹车')}` : lift ? ` ${tr('· 收油')}` : ''}`
      panel.turn.classList.toggle('slow', lift)
      panel.turn.classList.toggle('brake', brake)
      panel.turn.classList.toggle('right', curve > 0)
      break
    }
  }
  if (!direction) panel.cue = 'clear'
  panel.turn.hidden = direction === ''
  text(panel.turn, direction)
}

export function makeHUD() {
  bindSpotter(el('dialog'))
  const setup = el<HTMLButtonElement>('setup')
  const start = el<HTMLButtonElement>('start')
  const pause = el('pause')
  const count = el('count')
  const map = el('map')
  const visit = el('city-go')
  visit.innerHTML = cityEntry()
  el('drivers').innerHTML = playerPanel(0) + playerPanel(1)
  const ai = el('ai-settings')
  const order = el('order')
  const tower = timingTower(order)
  const timing = timingHUD(el('trial-timing'))
  const trial = el('trial')
  const solo = el('solo'),
    duel = el('duel')
  solo.innerHTML = `${icon('solo')}<span>${tr('单人')}<i> AI</i></span>`
  duel.innerHTML = `${icon('duel')}<span>${tr('双人')}<i>${pick('分屏', ' Screen')}</i></span>`
  el('cup').innerHTML = `${icon('trophy')}<span>${tr('杯赛')}</span>`
  trial.innerHTML = `${icon('timer')}<span>${tr('计时赛')}</span>`
  el('help').innerHTML = icon('question')
  el('inputs').innerHTML = `${icon('pad')}<span>${tr('操控')}</span>`
  const panels = [playerNodes(0), playerNodes(1)]
  start.innerHTML = `${icon('race')}<span>${tr('开始比赛')}</span><kbd>SPACE</kbd><b class="start-pad">A</b>`
  pause.innerHTML = icon('pause')
  let last: Race | undefined
  let previous = ''
  let outline: ReturnType<typeof mapPath>
  let dots: SVGCircleElement[] = []
  let headings: SVGPathElement[] = []
  let ghostDot: SVGCircleElement | undefined
  return (race: Race, keys: readonly [Controls, Controls], cup?: Championship) => {
    const racing = race.phase === 'racing'
    if (last !== race) {
      const c = race.circuit
      const single = race.humans === 1
      const timingRun = race.trial
      const rivals = race.cars.length - race.humans
      const extra = !single && rivals ? `<span class="duel-field">AI × ${rivals}</span>` : ''
      const { time, weather } = race.rules
      const conditions = `${weatherNames[weather]} · ${timeNames[time]}`
      const direction = c.reversed ? tr('反向') : tr('正向')
      const progress = cup
        ? english
          ? `Round ${cup.rounds.length + 1}/${calendar[cup.id].stages.length}`
          : `第 ${cup.rounds.length + 1}/${calendar[cup.id].stages.length} 站`
        : race.tour
          ? tourTitle
          : timingRun
            ? pick('不限圈数', 'Unlimited')
            : lapCount(race.laps)
      setup.title = `${trackText(c.name)} · ${direction} · ${conditions} · ${race.tour ? pick('设置车流、天气和时段', 'Set traffic, weather and time of day') : timingRun ? tr('设置赛道、天气和影子车') : tr('设置赛道、天气、圈数和 AI 对手')}`
      setup.dataset.direction = c.reversed ? 'reverse' : 'forward'
      setup.setAttribute(
        'aria-label',
        `${cup ? calendar[cup.id].title : tr('比赛设置')}${pick('，', ', ')}${trackText(c.name)}${pick('，', ', ')}${direction}${pick('，', ', ')}${race.tour ? tourTitle : timingRun ? tr('单圈计时') : `${progress}${pick('，', ', ')}${rivals} ${tr('名 AI')}`}${pick('，', ', ')}${conditions}`,
      )
      const symbols =
        time === 'day' ? icon(weather) : (weather === 'clear' ? '' : icon(weather)) + icon(time)
      const trackName =
        english && c.series === 'ring'
          ? '<b class="region">Nürburgring </b>Nordschleife'
          : trackText(c.name)
      setup.innerHTML = `${mapPath(c).svg}<span>${trackName}</span>${c.reversed ? `<b class="reverse">${pick('反向', 'REV')}</b>` : ''}<i></i><span>${progress}</span>${extra}<span class="weather-icon">${symbols}</span><span class="more">${icon('more')}</span>`
      document.body.dataset.mode = single ? 'solo' : 'duel'
      document.body.toggleAttribute('data-trial', !!timingRun)
      document.body.toggleAttribute('data-city', c.series === 'city')
      document.body.toggleAttribute('data-tour', race.tour)
      visit.hidden = race.phase !== 'grid' || c.series === 'city'
      const soloLabel = race.tour ? pick('单人巡游', 'Solo drive') : pick('单人 AI', 'Solo AI')
      solo.setAttribute('aria-label', soloLabel)
      text(solo, soloLabel)
      document.body.dataset.ai = String(rivals > 0)
      panels[1].panel.hidden = single
      solo.setAttribute('aria-pressed', String(race.rules.mode === 'solo'))
      trial.setAttribute('aria-pressed', String(!!timingRun))
      duel.setAttribute('aria-pressed', String(!single))
      const startText = race.tour
        ? pick('开始巡游', 'Start drive')
        : timingRun
          ? tr('开始计时')
          : tr('开始比赛')
      text(start.querySelector('span') as HTMLElement, startText)
      start.setAttribute('aria-label', startText)
      el('track').setAttribute(
        'aria-label',
        race.tour
          ? tourTitle
          : timingRun
            ? tr('单圈计时赛')
            : single
              ? `${pick('单人赛车，对战', 'Solo race vs')} ${race.rules.opponents} ${tr('名 AI')}`
              : `${pick('双人分屏赛车，左侧 P1', 'Split screen, left P1')} ${race.cars[0].palette.name}${pick('，右侧 P2', ', right P2')} ${race.cars[1].palette.name}${rivals ? `${pick('，对战', ', vs')} ${rivals} ${tr('名 AI')}` : ''}`,
      )
      for (const [id, panel] of panels.entries()) {
        panel.assistUntil = 0
        const car = race.cars[id]
        if (!car) continue
        const button = el(`garage-${id}`)
        const label = button.querySelector('.car-name')
        if (label) text(label, car.model === 'huracan' ? 'Huracán GT3 EVO2' : car.spec.name)
        const rubber = compounds[car.kit.tyre].name
        panel.tyre.textContent = rubber
        panel.aids.textContent = assistLabel(car.kit)
        panel.panel.toggleAttribute('data-manual', car.kit.manual)
        panel.tyre.dataset.code = compounds[car.kit.tyre].code
        panel.tyre.style.setProperty('--rubber', compounds[car.kit.tyre].color)
        const finish = `${car.palette.name} · ${patterns[car.pattern].name} · #${numberText(car.raceNumber)}`
        button.style.setProperty('--paint', car.palette.color)
        button.style.setProperty('--accent-paint', car.palette.accent)
        button.setAttribute(
          'aria-label',
          `P${id + 1} ${pick('换车与调校，当前', 'Garage, current car')} ${car.spec.name}${pick('，', ', ')}${rubber}${pick('，', ', ')}${finish}`,
        )
        button.title = `${car.spec.name} · ${finish} · ${rubber} ${pick('· 选车与调校', '· Change car or tune')}`
        panel.panel.dataset.vehicle = car.model
      }
      const label = race.tour
        ? `${pick('车流', 'Traffic')} · ${trafficLabel[race.rules.city?.traffic ?? 'normal']}`
        : timingRun
          ? timingRun.best
            ? `${tr('最佳')} ${formatTime(timingRun.best.time)}`
            : tr('我的纪录')
          : `AI × ${race.rules.opponents} · ${difficulties[race.rules.difficulty]}`
      ai.innerHTML = `${icon(timingRun ? 'timer' : 'tune')}<span>${label}</span>${icon('more')}`
      ai.setAttribute(
        'aria-label',
        race.tour
          ? label
          : timingRun
            ? `${pick('计时赛纪录，', 'Trial records, ')}${label}`
            : `${pick('设置 AI 对手，', 'AI setup, ')}${race.rules.opponents} ${pick('名，', 'AI, ')}${difficulties[race.rules.difficulty]}`,
      )
      outline = mapPath(c, race.cars.length)
      const credit = c.series === 'city' || c.surveyed
      map.classList.toggle('credited', credit)
      map.innerHTML = outline.svg + (credit ? '<small>© OpenStreetMap contributors</small>' : '')
      map.setAttribute('aria-hidden', String(single && !race.tour))
      const host = single ? panels[0].panel : map
      host.append(order)
      if (race.tour)
        map.insertAdjacentHTML(
          'beforeend',
          `<button type="button" id="open-atlas" title="${mapTitle} (B)" aria-label="${mapTitle}" aria-keyshortcuts="B">${icon('expand')}</button>`,
        )
      // Use the same identities as the timing tower. Both drivers may
      // independently choose the very same car, paint and livery.
      headings = race.tour ? [...map.querySelectorAll<SVGPathElement>('.map-heading')] : []
      for (const marker of headings) marker.removeAttribute('visibility')
      dots = [...map.querySelectorAll<SVGCircleElement>('.circuit circle')].reverse()
      ghostDot = undefined
      if (timingRun) {
        ghostDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
        ghostDot.id = 'ghost-dot'
        ghostDot.style.display = 'none'
        ghostDot.setAttribute('r', '6')
        if (timingRun.reference || timingRun.traces.some(Boolean)) dots[0].before(ghostDot)
      }
      if (!single) dots[1].setAttribute('r', '7')
      last = race
    }
    if (document.body.dataset.status !== race.phase) {
      document.body.dataset.status = race.phase
      start.hidden = race.phase !== 'grid'
      setup.disabled = race.phase !== 'grid'
      pause.hidden = race.phase !== 'countdown' && !racing
      map.hidden = !racing
    }
    const countdown =
      race.phase === 'countdown'
        ? String(Math.ceil(race.countdown))
        : racing && !race.tour && race.elapsed < 0.85
          ? 'GO!'
          : ''
    if (previous !== countdown) {
      previous = countdown
      count.innerHTML = countdown ? `<span class="countdown-digit">${countdown}</span>` : ''
    }
    const ranked = standings(race)
    for (let i = 0; i < race.humans; i++) info(panels[i], race.cars[i], race, keys[i], ranked)
    timing(race)
    tower(race, ranked)
    if (racing) {
      if (ghostDot && race.trial) {
        const pose = race.trial.visible && ghostPose(race.trial, race.elapsed)
        if (pose && !ghostDot.isConnected) dots[0].before(ghostDot)
        ghostDot.style.display = pose ? '' : 'none'
        if (pose) {
          const [x, y] = outline.pos(pose.distance, pose.offset)
          ghostDot.setAttribute('cx', String(x))
          ghostDot.setAttribute('cy', String(y))
        }
      }
      const points = race.cars.map((car) => outline.pos(car.distance, car.offset, car.street))
      const spacing = points.length === 2 ? 14 : 10.5
      // Give bunched-up drivers room on the map without changing their progress.
      for (let pass = 0; pass < 4; pass++)
        for (const [i, a] of points.entries()) {
          if (race.cars[i].finish !== null) continue
          for (let j = i + 1; j < points.length; j++) {
            if (race.cars[j].finish !== null) continue
            const b = points[j],
              dx = b[0] - a[0],
              dy = b[1] - a[1]
            const gap = Math.max(0.001, Math.hypot(dx, dy))
            if (gap >= spacing) continue
            const amount = (spacing - gap) / (2 * gap)
            a[0] -= amount * dx
            a[1] -= amount * dy
            b[0] += amount * dx
            b[1] += amount * dy
            // Keep dots on north-up maps clear of the attribution.
            if (race.circuit.surveyed) {
              const shift = clamp(0, 8 - Math.min(a[1], b[1]), 116 - Math.max(a[1], b[1]))
              a[1] += shift
              b[1] += shift
            }
          }
        }
      for (const [i, p] of points.entries()) {
        const pose = race.cars[i].street
        if (pose)
          headings[i].setAttribute(
            'transform',
            `translate(${p[0]} ${p[1]}) rotate(${mapHeading(pose.heading, race.circuit.reversed)})`,
          )
        dots[i].setAttribute('cx', String(p[0]))
        dots[i].setAttribute('cy', String(p[1]))
        dots[i].style.opacity = race.cars[i].finish === null ? '1' : '.35'
      }
    }
  }
}
