import { tr } from '../i18n.ts'
import '../photo.css'
import type { Command } from '../game/gamepad.ts'
import { driverName, type Race } from '../game/race.ts'
import { adjust, formats, initialOrbit, pan, photoSize } from '../render/photo-camera.ts'
import type { Shot } from '../render/replay-camera.ts'
import type { makeView } from '../render/view.ts'
import { icon } from './icons.ts'
import { expose, signature } from './photo-print.ts'

export type PhotoView = Pick<Awaited<ReturnType<typeof makeView>>, 'draw' | 'resize' | 'capture'>
export const cameraIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"><path d="M4 6h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2Z"/><circle cx="12" cy="13" r="4"/></svg>'

function editor(race: Race, id: number) {
  const car = race.cars[id]
  return `<div class="photo-top">
    <button id="photo-back" type="button" aria-label="${tr('返回回放')}" title="${tr('返回回放 (Esc / B)')}">${icon('left')}<span>${tr('返回回放')}</span></button>
    <strong>${tr('摄影模式')}</strong>
    <span>${driverName(race, car)}　${car.spec.short}</span>
    <button type="button" id="photo-pan" title="${tr('平移构图 (M / Menu)')}" aria-label="${tr('平移构图')}" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M2 12h20M12 2v20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/></svg>
      <span>${tr('平移')}</span>
    </button>
    <button type="button" id="photo-reset" title="${tr('重置构图 (R / View)')}" aria-label="${tr('重置构图')}">${icon('restart')}<span>${tr('重置')}</span></button>
  </div>
  <div id="photo-stage" aria-label="${tr('拖动环绕赛车，滚轮或双指缩放')}">
    <div id="photo-frame"><canvas id="photo-stamp" hidden></canvas></div>
  </div>
  <div class="photo-bottom">
    <div class="photo-bar">
      <select id="photo-format" aria-label="${tr('照片画幅')}" title="${tr('切换画幅 (F / Y)')}">
        <option>${tr('原屏')}</option><option>${tr('横幅 16:9')}</option><option>${tr('竖幅 9:16')}</option>
      </select>
      <div class="photo-zoom">
        <button id="photo-minus" type="button" aria-label="${tr('拉远')}" title="${tr('拉远 (- / LB)')}">−</button>
        <output id="photo-ratio"></output>
        <button id="photo-plus" type="button" aria-label="${tr('拉近')}" title="${tr('拉近 (+ / RB)')}">+</button>
      </div>
      <button type="button" id="photo-mark" aria-label="${tr('照片签名')}" aria-pressed="false" title="${tr('赛道、车型与车速签名 (I / X)')}">${icon('race')}<span>${tr('签名')}</span></button>
      <button class="photo-primary" type="button" id="photo-take" aria-label="${tr('拍照')}" title="${tr('拍照 (空格 / A)')}">${cameraIcon}<span>${tr('拍照')}</span></button>
    </div>
    <div class="photo-tips">
      <span>${tr('拖动或方向键调整角度　滚轮或 ± 变焦　M 平移　F 画幅　I 签名　空格 拍照')}</span>
      <span>${tr('十字键调整角度　LB / RB 变焦　Menu 平移　Y 画幅　X 签名　A 拍照　B 返回')}</span>
    </div>
    <div id="photo-message" role="status"></div>
  </div>
  <div id="photo-print" hidden>
    <div id="photo-resolution"></div>
    <img alt="${tr('赛车照片预览')}" />
    <small>${tr('手机也可以长按照片保存')}</small>
    <div class="photo-bar">
      <button id="photo-edit" type="button">${icon('left')}${tr('继续构图')}</button>
      <a id="photo-save" class="photo-primary" target="_blank" rel="noopener" download>${tr('保存图片')}</a>
    </div>
  </div>`
}

export function photoEditor(
  dialog: HTMLDialogElement,
  view: PhotoView,
  race: Race,
  selected: Shot,
  exit: () => void,
) {
  const { driver } = selected
  const orbit = initialOrbit(race.cars[driver])
  const shot = { ...selected, photo: orbit }
  const panel = document.createElement('section')
  panel.id = 'photo-mode'
  panel.innerHTML = editor(race, driver)
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    panel.querySelector(`#photo-${id}`) as T
  const stage = get('stage')
  const frame = get('frame')
  const canvas = document.getElementById('track') as HTMLCanvasElement
  const oldStyle = canvas.style.cssText
  const stamp = get<HTMLCanvasElement>('stamp')
  const mark = get('mark')
  const shift = get('pan')
  const shape = get<HTMLSelectElement>('format')
  const take = get<HTMLButtonElement>('take')
  const print = get('print')
  const img = print.querySelector('img') as HTMLImageElement
  const save = get<HTMLAnchorElement>('save')
  const status = get('message')
  let size = photoSize('原屏', innerWidth, innerHeight)
  let dirty = true
  let needsFit = false
  let url = ''
  let disposed = false
  let panning = false

  function draw() {
    view.draw(race, [], false, false, shot)
    dirty = false
  }
  function fit() {
    needsFit = false
    const rect = stage.getBoundingClientRect()
    if (!rect.width || !rect.height || disposed) return
    size = photoSize(formats[shape.selectedIndex], dialog.clientWidth, dialog.clientHeight)
    const scale = Math.min(rect.width / size.width, rect.height / size.height)
    frame.style.width = `${size.width * scale}px`
    frame.style.height = `${size.height * scale}px`
    const box = frame.getBoundingClientRect()
    // The existing WebGL canvas stays beneath the modal. Only the frame and
    // signature sit in the overlay, so orbiting performs no readback.
    const base = canvas.parentElement?.getBoundingClientRect()
    Object.assign(canvas.style, {
      left: `${box.left - (base?.left ?? 0)}px`,
      top: `${box.top - (base?.top ?? 0)}px`,
      width: frame.style.width,
      height: frame.style.height,
    })
    if (!stamp.hidden) signature(stamp, size, race, driver)
    view.resize()
    dirty = true
  }
  function move(x = 0, y = 0, z = 1) {
    if (panning && (x || y)) pan(orbit, x / 160, -y / 80)
    else adjust(orbit, x, y, z)
    get('ratio').textContent = `${orbit.zoom.toFixed(1)}×`
    dirty = true
  }
  function releasePrint() {
    img.removeAttribute('src')
    save.removeAttribute('href')
    if (url) URL.revokeObjectURL(url)
    url = ''
    print.hidden = true
  }
  function back() {
    if (!print.hidden) {
      releasePrint()
      take.focus({ preventScroll: true })
      return
    }
    disposed = true
    observer.disconnect()
    panel.remove()
    dialog.removeAttribute('data-photo')
    dialog.setAttribute('aria-label', tr('精彩回放'))
    canvas.style.cssText = oldStyle
    view.resize()
    exit()
  }
  async function shutter() {
    if (take.disabled || !print.hidden) return
    if (needsFit) fit()
    take.disabled = true
    status.textContent = ''
    const paper = size
    try {
      const file = await expose(view, race, shot, paper, stamp.hidden ? undefined : stamp)
      if (disposed) return
      url = URL.createObjectURL(file)
      img.src = url
      save.href = url
      save.download = `ApexDuel-${race.cars[driver].model}-${Math.round(race.elapsed * 1000)}-${paper.width}x${paper.height}.png`
      get('resolution').textContent = `${tr('照片预览')}　${paper.width} × ${paper.height}　PNG`
      print.hidden = false
      save.focus({ preventScroll: true })
    } catch {
      status.textContent = tr('照片生成失败，请返回回放后重试')
    } finally {
      take.disabled = false
    }
  }
  function command(key: Command) {
    if (key === 'back') return back()
    if (!print.hidden) {
      if (key === 'confirm') save.click()
      return
    }
    switch (key) {
      case 'menu':
        panning = !panning
        shift.setAttribute('aria-pressed', String(panning))
        stage.style.cursor = panning ? 'move' : ''
        break
      case 'confirm':
        void shutter()
        break
      case 'up':
        move(0, 4)
        break
      case 'down':
        move(0, -4)
        break
      case 'left':
        move(-8)
        break
      case 'right':
        move(8)
        break
      case 'guide':
        move(0, 0, 1.15)
        break
      case 'previous':
        move(0, 0, 1 / 1.15)
        break
      case 'devices':
        if (panning) command('menu')
        Object.assign(orbit, initialOrbit(race.cars[driver]))
        move()
        break
      case 'camera':
        shape.selectedIndex = (shape.selectedIndex + 1) % formats.length
        fit()
        break
      case 'lights':
        stamp.hidden = !stamp.hidden
        mark.setAttribute('aria-pressed', String(!stamp.hidden))
        if (!stamp.hidden) signature(stamp, size, race, driver)
        break
    }
  }
  const keys: Record<string, Command> = {
    KeyM: 'menu',
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    Minus: 'previous',
    NumpadSubtract: 'previous',
    Equal: 'guide',
    NumpadAdd: 'guide',
    KeyR: 'devices',
    KeyF: 'camera',
    KeyI: 'lights',
    Space: 'confirm',
    KeyP: 'back',
  }
  function keyboard(event: KeyboardEvent) {
    if (event.isComposing || event.target instanceof HTMLSelectElement) return
    const code = event.code
    if (!keys[code]) return
    event.preventDefault()
    if (!event.repeat || code.startsWith('Arrow') || keys[code] === 'previous' || keys[code] === 'guide')
      command(keys[code])
  }
  const pointers = new Map<number, { x: number; y: number }>()
  stage.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return
    e.preventDefault()
    stage.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  stage.onpointermove = (e) => {
    const before = pointers.get(e.pointerId)
    if (!before) return
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((p) => p !== before)
      if (other) {
        const from = Math.hypot(before.x - other.x, before.y - other.y)
        const to = Math.hypot(e.clientX - other.x, e.clientY - other.y)
        if (from > 5 && to > 5) move(0, 0, to / from)
      }
    } else if (panning) {
      pan(orbit, (e.clientX - before.x) / frame.clientWidth, (e.clientY - before.y) / frame.clientHeight)
      dirty = true
    } else {
      const unit = Math.min(stage.clientWidth, stage.clientHeight)
      move(((before.x - e.clientX) * 155) / unit, ((e.clientY - before.y) * 85) / unit)
    }
    before.x = e.clientX
    before.y = e.clientY
  }
  stage.onpointerup =
    stage.onpointercancel =
    stage.onlostpointercapture =
      (e) => {
        pointers.delete(e.pointerId)
      }
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const amount = e.deltaY * (e.deltaMode === 0 ? 1 : 16)
      move(0, 0, Math.exp(-Math.sign(amount) * Math.min(0.25, Math.abs(amount) * 0.0019)))
    },
    { passive: false },
  )
  shape.onchange = () => {
    fit()
    take.focus({ preventScroll: true })
  }
  get('back').onclick = get('edit').onclick = back
  get('minus').onclick = () => command('previous')
  get('plus').onclick = () => command('guide')
  get('reset').onclick = () => command('devices')
  shift.onclick = () => command('menu')
  mark.onclick = () => command('lights')
  take.onclick = shutter
  dialog.setAttribute('data-photo', '')
  dialog.setAttribute('aria-label', tr('摄影模式'))
  dialog.append(panel)
  // The WebGL canvas has its own ResizeObserver higher in the tree. Apply
  // changes on the next replay tick to avoid a resize loop on rotation.
  const observer = new ResizeObserver(() => {
    needsFit = true
  })
  observer.observe(stage)
  fit()
  move()
  draw()
  take.focus({ preventScroll: true })
  return {
    draw,
    keyboard,
    command,
    back,
    tick: () => {
      if (needsFit) fit()
      if (dirty) draw()
    },
  }
}
