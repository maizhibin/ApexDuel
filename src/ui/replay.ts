import { pick, tr, trackText } from '../i18n.ts'
import '../replay.css'
import { clamp, wrap } from '../game/circuit.ts'
import type { Command } from '../game/gamepad.ts'
import { driverName, formatTime, type Race } from '../game/race.ts'
import { type Clip, type Recording, replayStep } from '../game/replay.ts'
import { type Cut, direct, shotAt } from '../game/replay-director.ts'
import { angles, type Shot } from '../render/replay-camera.ts'
import { icon } from './icons.ts'
import { cameraIcon, type PhotoView, photoEditor } from './photo.ts'

const names = {
  trackside: tr('场边跟拍'),
  follow: tr('贴地跟车'),
  aerial: tr('高空追随'),
  front: tr('迎面追拍'),
  director: tr('自动导播'),
}
const shotNames = {
  duel: tr('争位'),
  finish: tr('冲线'),
  front: tr('迎面'),
  chase: tr('跟车'),
  brake: tr('重刹'),
  crane: tr('俯拍'),
}
const rates = [1, 0.5, 0.25, 2]
const film =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="3"/><path fill="currentColor" stroke="none" d="M10 8l6 4-6 4z"/></svg>'

// Keep the actual pause/results dialog mounted underneath. Returning from a
// clip must not re-run menu setup, recalculate scores or persist a second lap.
export function replayPlayer(view: PhotoView, restore: () => void) {
  let active: ReturnType<typeof play> | undefined
  function offer(host: HTMLDialogElement, recording?: Recording) {
    if (!recording?.available) return
    const launch = document.createElement('button')
    launch.className = 'secondary replay-launch'
    launch.type = 'button'
    launch.dataset.cmd = 'replay'
    launch.setAttribute('aria-haspopup', 'dialog')
    launch.setAttribute('aria-label', tr('精彩回放'))
    launch.title = tr('精彩回放')
    launch.innerHTML = `${film}<span>${tr('精彩回放')}</span>`
    const restart = host.querySelector('.pause-list [data-cmd="start"]')
    const footer = host.querySelector('footer')
    if (restart) {
      const pair = document.createElement('div')
      pair.className = 'control-links'
      restart.before(pair)
      pair.append(launch, restart)
    } else if (footer) {
      footer.classList.add('has-replay')
      footer.querySelector('.action')?.before(launch)
    }
    launch.onclick = () => {
      const clip = recording.clip()
      if (!clip || active) return
      active = play(clip, view, restart ? tr('返回暂停') : tr('返回结算'), () => {
        active = undefined
        view.resize()
        restore()
        launch.focus({ preventScroll: true })
      })
    }
  }
  return {
    offer,
    get active() {
      return active
    },
  }
}

function controls(race: Race, back: string) {
  return `<div class="replay-head">
    <strong class="replay-badge" id="replay-badge">REPLAY</strong>
    <span class="replay-course">${trackText(race.circuit.name)}${race.circuit.reversed ? ` ${tr('· 反向')}` : ''}</span>
    <time id="replay-clock"></time>
    <button type="button" id="replay-finish" title="${tr('回到冲线前 3 秒 (F / View)')}" aria-label="${tr('回看冲线')}" aria-keyshortcuts="F" hidden>${icon('race')}<span>${tr('回看冲线')}</span></button>
    <button type="button" id="replay-photo" title="${tr('摄影模式 (P / Menu)')}" aria-label="${tr('摄影模式')}" aria-keyshortcuts="P">${cameraIcon}<span>${tr('摄影')}</span></button>
    <button type="button" id="replay-hide" title="${tr('纯净画面，点击画面恢复 (V / RB)')}" aria-label="${tr('纯净画面')}" aria-keyshortcuts="V">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m3 3 18 18M5 6q-2 1-4 6 6 10 15 7M9 5q8-3 14 7l-3 4M9 10a4 4 0 0 0 5 5"/></svg>
    </button>
    <button type="button" id="replay-close" title="${back} (Esc / B)">${icon('close')}${back}</button>
  </div>
  <div class="replay-deck">
    <div class="replay-info"><span id="replay-name"></span><span id="replay-car"></span>
      <strong id="replay-speed"></strong><small>KM/H</small>
    </div>
    <div class="replay-picks">
      <div title="${tr('切换机位 (C / Y)')}">${film}<select aria-label="${tr('回放机位')}" id="replay-camera" aria-keyshortcuts="C">
        ${angles.map((a) => `<option value="${a}">${names[a]}</option>`).join('')}
      </select>${icon('more')}</div>
      <div title="${tr('切换车手 (↑ / ↓)')}">${icon('wheel')}<select aria-label="${tr('回放车手')}" id="replay-driver" aria-keyshortcuts="ArrowUp ArrowDown" ${race.cars.length === 1 ? 'disabled' : ''}>
        ${race.cars.map((car) => `<option value="${car.id}">${driverName(race, car)}</option>`).join('')}
      </select>${icon('more')}</div>
      <div title="${tr('播放速度 (S / X)')}">${icon('timer')}<select aria-label="${tr('播放速度')}" id="replay-rate" aria-keyshortcuts="S">
        ${rates.map((n) => `<option value="${n}">${n}×</option>`).join('')}
      </select>${icon('more')}</div>
    </div>
    <div class="replay-scrub">
      <button type="button" id="replay-back" title="${tr('后退 2 秒 (←)')}" aria-label="${tr('后退 2 秒')}" aria-keyshortcuts="ArrowLeft">${icon('left')}</button>
      <button type="button" id="replay-play" aria-keyshortcuts="Space"></button>
      <button type="button" id="replay-ahead" title="${tr('前进 2 秒 (→)')}" aria-label="${tr('前进 2 秒')}" aria-keyshortcuts="ArrowRight">${icon('right')}</button>
      <time id="replay-time"></time>
      <input type="range" min="0" step="any" id="replay-seek" aria-label="${tr('回放进度')}" />
      <time id="replay-end"></time>
    </div>
    <div class="replay-keys" aria-hidden="true">
      <span>${tr('空格 播放　← → 进退 2 秒　, . 逐帧　C 机位　↑ ↓ 车手　S 倍速　V 纯净画面')}</span>
      <span>${tr('A 播放　← → 进退 2 秒　Y 机位　↑ ↓ 车手　X 倍速　RB 纯净画面　B 返回')}</span>
    </div>
  </div>
  <button type="button" id="replay-reveal" aria-label="${tr('显示回放控制')}" hidden></button>`
}

function play(clip: Clip, view: PhotoView, back: string, restore: () => void) {
  const dialog = document.createElement('dialog')
  dialog.id = 'replay'
  dialog.setAttribute('aria-label', tr('精彩回放'))
  dialog.innerHTML = controls(clip.sample(0), back)
  document.body.append(dialog)
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    dialog.querySelector(`#replay-${id}`) as T
  const camera = get<HTMLSelectElement>('camera')
  const driver = get<HTMLSelectElement>('driver')
  const rate = get<HTMLSelectElement>('rate')
  const toggle = get<HTMLButtonElement>('play')
  const slider = get<HTMLInputElement>('seek')
  const reveal = get<HTMLButtonElement>('reveal')
  const finish = get<HTMLButtonElement>('finish')
  const clock = get('clock')
  const speed = get('speed')
  const time = get('time')
  const shot: Shot = { driver: 0, angle: 'trackside' }
  const badge = get('badge')
  const plans: Cut[][] = []
  slider.max = String(clip.duration)
  const stamp = (s: number) => formatTime(s).slice(0, -2)
  get('end').textContent = stamp(clip.duration)

  let position = 0
  let previous: number | undefined
  let playing = false
  let dragging = false
  let dirty = true
  let photo: ReturnType<typeof photoEditor> | undefined

  function draw() {
    if (photo) return photo.draw()
    const race = clip.sample(position)
    const car = race.cars[shot.driver]
    shot.take = shot.angle === 'director' ? shotAt(plans[shot.driver], race.elapsed) : undefined
    const label = shot.take ? shotNames[shot.take.cut.kind] : 'REPLAY'
    if (badge.textContent !== label) badge.textContent = label
    speed.textContent = String(Math.round(Math.abs(car.speed) * 3.6))
    clock.textContent = formatTime(race.elapsed)
    time.textContent = stamp(position)
    if (!dragging) slider.valueAsNumber = position
    slider.style.setProperty('--progress', `${(100 * position) / clip.duration}%`)
    slider.setAttribute(
      'aria-valuetext',
      `${position.toFixed(1)} ${pick('秒，共', ' s of ')} ${clip.duration.toFixed(1)} ${tr('秒')}`,
    )
    view.draw(race, [], false, false, shot)
    dirty = false
  }

  function clean(value: boolean) {
    reveal.hidden = !value
    dialog.toggleAttribute('data-clean', value)
    ;(value ? reveal : toggle).focus({ preventScroll: true })
  }
  function setPlaying(run: boolean) {
    if (run && position === clip.duration) position = 0
    previous = undefined
    playing = run
    const end = position === clip.duration
    const label = playing ? tr('暂停回放') : end ? tr('重新播放') : tr('播放回放')
    toggle.innerHTML = icon(playing ? 'pause' : end ? 'restart' : 'play')
    toggle.setAttribute('aria-label', label)
    toggle.title = `${label} (Space / A)`
    if (end && !reveal.hidden) clean(false)
  }
  function seek(where: number) {
    const atEnd = position === clip.duration
    position = clamp(where, 0, clip.duration)
    if (position === clip.duration || atEnd) setPlaying(false)
    previous = undefined
    dirty = true
  }
  function tick(now: number) {
    if (photo) return photo.tick()
    if (playing && !dragging) {
      const dt = previous === undefined ? 0 : (now - previous) / 1000
      previous = now
      position = Math.min(clip.duration, position + Math.max(0, dt) * Number(rate.value))
      if (position === clip.duration) setPlaying(false)
      dirty = true
    }
    if (dirty) draw()
  }
  function select() {
    shot.angle = angles[camera.selectedIndex]
    shot.driver = driver.selectedIndex
    if (shot.angle === 'director') plans[shot.driver] ??= direct(clip, shot.driver)
    const race = clip.sample(position)
    const car = race.cars[shot.driver]
    get('name').textContent = driverName(race, car)
    get('car').textContent = car.spec.short
    dialog.style.setProperty('--paint', car.palette.color)
    const crossing = clip.finish[shot.driver]
    finish.hidden = crossing === null || crossing < clip.start
    dirty = true
  }
  function cycle(element: HTMLSelectElement, delta: number) {
    element.selectedIndex = wrap(element.selectedIndex + delta, element.options.length)
    select()
  }
  function exit() {
    dialog.close()
    dialog.remove()
    document.body.removeAttribute('data-replay')
    restore()
  }
  function command(key: Command) {
    if (photo) return photo.command(key)
    switch (key) {
      case 'menu':
        if (dragging) return
        setPlaying(false)
        if (!reveal.hidden) clean(false)
        photo = photoEditor(dialog, view, clip.sample(position), shot, () => {
          photo = undefined
          draw()
          get('photo').focus({ preventScroll: true })
        })
        return
      case 'back':
        return exit()
      case 'confirm':
        return setPlaying(!playing)
      case 'camera':
        return cycle(camera, 1)
      case 'previous':
        return cycle(camera, -1)
      case 'lights':
        return cycle(rate, 1)
      case 'guide':
        return clean(!!reveal.hidden)
      case 'devices': {
        const crossing = clip.finish[shot.driver]
        if (crossing === null || crossing < clip.start) return
        seek(crossing - clip.start - 3)
        return setPlaying(true)
      }
      case 'up':
      case 'down':
        return cycle(driver, key === 'up' ? -1 : 1)
      case 'left':
      case 'right':
        return seek(position + (key === 'left' ? -2 : 2))
    }
  }
  const keys: Record<string, Command> = {
    KeyP: 'menu',
    Space: 'confirm',
    KeyC: 'camera',
    KeyS: 'lights',
    KeyV: 'guide',
    KeyF: 'devices',
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
  }
  function keyboard(event: KeyboardEvent) {
    if (photo) return photo.keyboard(event)
    if (event.isComposing || event.target instanceof HTMLSelectElement) return
    const code = event.code
    if (code === 'Home' || code === 'End') seek(code === 'Home' ? 0 : clip.duration)
    else if (code === 'Comma' || code === 'Period') {
      setPlaying(false)
      seek(position + (code === 'Comma' ? -1 : 1) * replayStep)
    } else if (keys[code]) {
      if (!event.repeat || code.startsWith('Arrow')) command(keys[code])
    } else return
    event.preventDefault()
  }
  dialog.oncancel = (event) => {
    event.preventDefault()
    if (photo) return photo.back()
    exit()
  }
  for (const choice of [driver, camera, rate]) {
    choice.onchange = () => {
      select()
      toggle.focus({ preventScroll: true })
    }
  }
  get('close').onclick = exit
  get('photo').onclick = () => command('menu')
  get('hide').onclick = () => clean(true)
  finish.onclick = () => command('devices')
  reveal.onclick = () => clean(false)
  toggle.onclick = () => command('confirm')
  get('back').onclick = () => command('left')
  get('ahead').onclick = () => command('right')
  slider.oninput = () => seek(slider.valueAsNumber)
  // WebKit can stop moving a native range thumb once its host captures
  // the pointer. Map the entire gesture ourselves, even outside the track.
  // Keyboard and assistive controls keep the native range input above.
  function scrub(event: PointerEvent) {
    const { left, width } = slider.getBoundingClientRect()
    const thumb = 17
    const progress = (event.clientX - left - thumb / 2) / Math.max(1, width - thumb)
    seek(progress * clip.duration)
    slider.valueAsNumber = position
  }
  slider.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || dragging) return
    e.preventDefault()
    slider.focus({ preventScroll: true })
    slider.setPointerCapture(e.pointerId)
    dragging = true
    scrub(e)
  }
  slider.onpointermove = (e) => {
    if (dragging && slider.hasPointerCapture(e.pointerId)) scrub(e)
  }
  slider.onpointerup = (e) => {
    if (dragging && slider.hasPointerCapture(e.pointerId)) scrub(e)
  }
  slider.onlostpointercapture = () => {
    dragging = false
    previous = undefined
  }

  document.body.setAttribute('data-replay', '')
  dialog.showModal()
  toggle.focus({ preventScroll: true })
  view.resize()
  select()
  setPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  draw()
  return {
    draw,
    tick,
    keyboard,
    pause() {
      dragging = false
      setPlaying(false)
    },
    pad(key: Command) {
      document.body.setAttribute('data-pad-nav', '')
      command(key)
    },
  }
}
