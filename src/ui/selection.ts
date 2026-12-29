import { type Circuit, circuits } from '../game/circuit.ts'
import { measureSetup } from '../game/garage.ts'
import { copyLivery, type Livery, liveryFor, numberText, patterns, sameLivery } from '../game/livery.ts'
import type { Player, Race } from '../game/race.ts'
import { timeNames, weatherNames } from '../game/setup.ts'
import { editions, garage, isPrototype, type Model, marques, vehicles } from '../game/vehicles.ts'
import { english, lapCount, pick, tr, trackLabels, trackText } from '../i18n.ts'
import { type CarLiveries, modelScheme } from './car-liveries.ts'
import { osm, tourTitle } from './city.ts'
import { vehicleInfo } from './dialogs.ts'
import { el, mapPath } from './hud.ts'
import { icon } from './icons.ts'
import { changeScene, menuMotion } from './motion.ts'

export type Screen = 'tracks' | 'cars' | 'grid'
type Page = Exclude<Screen, 'grid'>
type Hooks = {
  chooseTrack: (index: number, reverse: boolean) => void
  chooseCar: (id: Player, model: Model) => void
  liveries: (id: Player) => CarLiveries
  display: (id: Player, host: HTMLElement) => void
  garage: (id: Player, tab: 'appearance' | 'tuning') => void
  options: () => void
  navigate: (to: Screen) => void
  start: () => void
}

const thumbnails = import.meta.glob<string>('../art/garage/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
})
const stockPhoto = (model: Model) => thumbnails[`../art/garage/${model}.webp`]
const all = pick('全部', 'All')
const groups = {
  original: tr('原创赛道'),
  f1: tr('F1 赛道'),
  ring: tr('纽北'),
  city: pick('城市', 'City'),
}
const categories = {
  tracks: { all, ...groups },
  cars: { all, gt: 'GT', formula: pick('方程式', 'Formula'), prototype: pick('原型车', 'Prototype') },
}
const two = (n: number) => String(n).padStart(2, '0')
const series = (m: Model) => (m === 'formula' ? 'formula' : isPrototype(m) ? 'prototype' : 'gt')
const km = (c: Circuit) => (c.length / 1000).toFixed(3)
const credit = (c: Circuit) => {
  if (c.series === 'original') return ''
  const extra =
    c.series === 'ring'
      ? ' · <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener noreferrer">© GeoBasis-DE / LVermGeoRP</a>'
      : ''
  return `<small class="route-credit">${osm}${extra}</small>`
}

function trackDetails(c: Circuit) {
  let low = Infinity,
    high = -Infinity,
    bank = 0
  for (const { height, bank: slope } of c.samples) {
    low = Math.min(height, low)
    high = Math.max(height, high)
    if (c.banking) bank = Math.max(bank, Math.abs(slope ?? 0))
  }
  const camber = bank
    ? `<i></i>${pick('最大倾角', 'Max banking')} ${Math.round((Math.atan(bank) * 180) / Math.PI)}°`
    : ''
  const elevation = high - low
  const location = c.country ? trackText(c.country) : groups[c.series]
  const alt = english ? '' : `<p class="track-roman" lang="en">${trackLabels[c.name]}</p>`
  return `<div class="track-info">
    <div class="intro-line"><span>${location}</span><i></i>${trackText(c.difficulty)}${camber}</div>
    <h2 lang="${english ? 'en' : 'zh-CN'}">${trackText(c.name)}</h2>${alt}
    <div class="track-facts">
      <div><small>${pick('单圈长度', 'Lap length')}</small><b>${km(c)}</b> km</div>
      ${elevation >= 1 ? `<div><small>${tr('高差')}</small><b>${elevation.toFixed(c.series === 'f1' ? 1 : 0)}</b> m</div>` : ''}
      <div><small>${tr('行驶方向')}</small><span class="route-direction">
        <button type="button" data-reverse="false" aria-pressed="${!c.reversed}">${icon('right')}${tr('正向')}</button>
        <button type="button" data-reverse="true" aria-pressed="${c.reversed}">${icon('left')}${tr('反向')}</button>
      </span></div>
    </div>
  </div>
  <div class="course-drawing">${mapPath(c).svg}${credit(c)}</div>`
}

function trackCards() {
  return circuits
    .map(
      (c) => `<button type="button" class="choice-card" data-track="${c.index}" data-class="${c.series}">
    <span class="cover-art" data-scene="${c.index}"></span>
    <span class="tile-no">${two(c.index + 1)}</span>
    <span class="tile-name">${trackText(c.name)}</span>
    <span class="tile-tick">${icon('check')}</span>
  </button>`,
    )
    .join('')
}
function carCards() {
  return garage
    .map(
      (
        m,
      ) => `<button type="button" class="choice-card" data-car="${m}" data-class="${series(m)}" aria-label="${vehicles[m].name}">
    <img draggable="false" src="${stockPhoto(m)}" alt="">
    <i class="tile-paint" aria-hidden="true"></i>
    <span class="tile-name">${vehicles[m].short}</span>
    <span class="tile-tick">${icon('check')}</span>
  </button>`,
    )
    .join('')
}

function pageMarkup(screen: Page) {
  const tracks = screen === 'tracks'
  const tabs = Object.entries(categories[screen])
    .map(([group, label]) => `<button type="button" data-filter="${group}">${label}</button>`)
    .join('')
  const title = tracks ? tr('选择赛道') : pick('选择赛车', 'Choose your car')
  const left = tracks
    ? `<button id="event-options" type="button" aria-haspopup="dialog"></button>`
    : `<button id="car-back" type="button">${icon('left')}${pick('返回选赛道', 'Back to tracks')}</button>
       <span id="chosen-course"></span>`
  return `<div class="cover-art panorama" id="stage-art"></div>
    <div class="stage">
      <div class="stage-title">
        <span class="step-tag" aria-hidden="true">${tracks ? '01' : '02'}</span>
        <span>${title}</span>
        <span class="step-lines" aria-hidden="true"><i></i><i></i></span>
      </div>
      ${
        tracks
          ? `<div id="route-info" aria-live="polite"></div>`
          : `<div class="vehicle-left">
          <div id="driver-choice"></div>
          <div id="spec-sheet" aria-live="polite">
            <div class="intro-line" id="car-series"></div>
            <h2 id="car-edition"></h2><p id="car-engine"></p>
            <div id="car-bars" class="vehicle-bars"></div>
          </div>
          <div class="workshop-tools">
            <button id="car-paint" type="button" aria-haspopup="dialog">${icon('paint')}<span></span></button>
            <button id="car-tune" type="button" aria-haspopup="dialog">${icon('tune')}${pick('调校', 'Tune')}</button>
          </div>
         </div>
         <div id="turntable"></div><span class="drag-prompt">${icon('rotate')}${pick('拖动旋转', 'Drag to rotate')}</span>`
      }
    </div>
    <div class="catalogue">
      <div class="rail-tools">
        <div class="choice-filters" role="group" aria-label="${pick('分类', 'Filter')}">${tabs}</div>
        <div class="rail-arrows">
          <span id="item-counter"></span>
          <button type="button" id="prev-item" aria-label="${pick('上一项', 'Previous')}">${icon('left')}</button>
          <button type="button" id="next-item" aria-label="${pick('下一项', 'Next')}">${icon('right')}</button>
        </div>
      </div>
      <div id="choice-rail" role="group" aria-label="${title}">${tracks ? trackCards() : carCards()}</div>
    </div>
    <div class="selection-actions">
      ${left}
      <button type="button" id="grid-preview" aria-label="${pick('发车区', 'View grid')}">${icon('windshield')}<span>${pick('发车区', 'View grid')}</span></button>
      ${
        tracks
          ? `<button id="track-next" type="button" class="selection-cta">${pick('选择赛车', 'Choose car')}${icon('right')}</button>`
          : `<button id="car-start" type="button" class="selection-cta"></button>`
      }
    </div>`
}

// Keep the chosen venue and driver colours on screen while WebGL builds
// an uncached world. The moving strip is indeterminate, never a fake ETA.
function gridIntro(race: Race, art: HTMLElement) {
  const card = document.createElement('section')
  const cars = race.cars
    .slice(0, race.humans)
    .map(
      (car) =>
        `<span><i style="background:${car.palette.color}"></i>P${car.id + 1} · ${vehicles[car.model].short}</span>`,
    )
  card.id = 'grid-intro'
  card.setAttribute('role', 'status')
  card.innerHTML = `<div class="arrival">
      <b>${icon('race')}${pick('正在准备赛道', 'Preparing track')}</b>
      <strong>${trackText(race.circuit.name)}${race.circuit.reversed ? ` · ${tr('反向')}` : ''}</strong>
      <div>${cars.join('')}</div>
    </div>`
  art.dataset.scene = String(race.circuit.index)
  card.prepend(art)
  document.body.append(card)
  return card
}

export function selection(hooks: Hooks) {
  const root = el('selection')
  const backdrop = document.createElement('div')
  backdrop.className = 'cover-art'
  backdrop.setAttribute('aria-hidden', 'true')
  let page: Page | undefined
  let driver: Player = 0
  let race: Race
  let filter = 'all'
  let items: HTMLButtonElement[] = []
  let current = 0
  type Photo = { look: Livery; url?: string }
  const photos = [new Map<Model, Photo>(), new Map<Model, Photo>()]
  const swatch = document.createElement('canvas')
  swatch.width = 384
  swatch.height = 192
  swatch.setAttribute('aria-hidden', 'true')
  const primary = () => el(page === 'tracks' ? 'track-next' : 'car-start')

  function reveal(item: HTMLElement, smooth = false) {
    const rail = el('choice-rail')
    const pos = item.offsetLeft + (item.offsetWidth - rail.clientWidth) / 2
    rail.scrollTo({ left: pos, behavior: smooth && menuMotion() ? 'smooth' : 'instant' })
  }
  window.addEventListener('resize', () => {
    if (page && items[current]) reveal(items[current])
  })
  function updateRail(fresh = false) {
    const tracks = page === 'tracks'
    const selected = tracks
      ? `[data-track="${race.circuit.index}"]`
      : `[data-car="${race.cars[driver].model}"]`
    const active = root.querySelector<HTMLButtonElement>(selected)
    if (!active) return
    if (filter !== 'all' && active.dataset.class !== filter) filter = 'all'
    items = []
    for (const node of root.querySelectorAll<HTMLButtonElement>('.choice-card')) {
      node.hidden = filter !== 'all' && node.dataset.class !== filter
      node.setAttribute('aria-pressed', String(node === active))
      if (!node.hidden) items.push(node)
    }
    current = items.indexOf(active)
    for (const tab of root.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.filter === filter))
    }
    el('item-counter').innerHTML = `<b>${two(current + 1)}</b> / ${two(items.length)}`
    el<HTMLButtonElement>('prev-item').disabled = items.length < 2
    el<HTMLButtonElement>('next-item').disabled = items.length < 2
    reveal(active, !fresh)
  }
  function drawTrack() {
    const c = race.circuit
    changeScene(el('stage-art'), String(c.index))
    const before = (document.activeElement as HTMLElement)?.dataset.reverse
    el('route-info').innerHTML = trackDetails(c)
    const path = el('route-info').querySelector<SVGPathElement>('.circuit:not(.lake-map)>path')
    if (path) {
      const trace = path.cloneNode() as SVGPathElement
      const length = path.getTotalLength()
      trace.style.strokeDasharray = `${length * 0.18} ${length * 0.82}`
      trace.style.setProperty('--lap-offset', String(-length))
      trace.classList.add('course-trace')
      path.after(trace)
    }
    if (before)
      root.querySelector<HTMLButtonElement>(`[data-reverse="${before}"]`)?.focus({ preventScroll: true })
    const { weather, time } = race.rules
    const laps = race.tour ? tourTitle : race.trial ? pick('不限圈数', 'Unlimited') : lapCount(race.laps)
    el('event-options').innerHTML =
      `${icon('tune')}<b>${tr('比赛设置')}</b><span>${laps}</span><span>${icon(weather)}${weatherNames[weather]}</span><span>${icon(time === 'day' ? 'clear' : time)}${timeNames[time]}</span>${icon('more')}`
  }
  // Keep a small snapshot of each car seen on this page. A repaint, a
  // driver change or a late blob callback must not show another car's look.
  function rememberPhoto(id: Player, model: Model, look: Livery) {
    const cache = photos[id]
    const prior = cache.get(model)
    if (prior && sameLivery(prior.look, look)) return
    if (prior?.url) URL.revokeObjectURL(prior.url)
    const photo: Photo = { look: copyLivery(look) }
    cache.set(model, photo)
    swatch.toBlob(
      (blob) => {
        if (!blob || cache.get(model) !== photo) return
        photo.url = URL.createObjectURL(blob)
        if (driver === id) showPhotos()
      },
      'image/webp',
      0.9,
    )
  }
  function showPhotos() {
    const { global, cars } = hooks.liveries(driver)
    for (const node of root.querySelectorAll<HTMLButtonElement>('[data-car]')) {
      const model = node.dataset.car as Model
      const photo = photos[driver].get(model)
      const style = global ? race.rules.setup[driver] : (cars[model] ?? modelScheme(model, driver))
      const look = liveryFor(driver, style)
      const image = node.querySelector('img')
      if (!image) continue
      const url = photo && sameLivery(photo.look, look) ? photo.url : undefined
      if (image.dataset.photo !== url) {
        image.src = url ?? stockPhoto(model)
        if (url) image.dataset.photo = url
        else delete image.dataset.photo
      }
      node.setAttribute(
        'aria-description',
        `${look.palette.name} · ${patterns[look.pattern].name} · #${numberText(look.raceNumber)}`,
      )
      node.style.setProperty('--body-paint', look.palette.color)
      node.style.setProperty('--accent-paint', look.palette.accent)
    }
  }
  function drawCar() {
    // Keep the selected venue decoded behind the car picker. A new CSS
    // request on the launch frame can trail shader compilation by a second.
    backdrop.dataset.scene = String(race.circuit.index)
    if (!backdrop.isConnected) root.prepend(backdrop)
    const { model, spec } = race.cars[driver]
    const { global } = hooks.liveries(driver)
    const paint = el('car-paint')
    paint.toggleAttribute('data-global', global)
    const label = paint.querySelector('span')
    if (label) label.textContent = global ? pick('全局涂装', 'Global livery') : tr('涂装')
    const tabs = el('driver-choice')
    tabs.hidden = race.humans === 1
    const prior = (document.activeElement as HTMLElement)?.dataset.driver
    tabs.innerHTML = ([0, 1] as const)
      .slice(0, race.humans)
      .map(
        (id) =>
          `<button type="button" data-driver="${id}" aria-label="P${id + 1} · ${vehicles[race.rules.vehicles[id]].name}" aria-pressed="${driver === id}"><b>P${id + 1}</b><span>${vehicles[race.rules.vehicles[id]].short}</span></button>`,
      )
      .join('')
    if (prior)
      tabs.querySelector<HTMLButtonElement>(`[data-driver="${prior}"]`)?.focus({ preventScroll: true })
    const { bars } = vehicleInfo(spec, measureSetup(model, race.rules.weather, race.rules.setup[driver]))
    el('car-series').innerHTML = `${marques[model]}<i></i>${categories.cars[series(model)]}`
    el('car-edition').textContent = editions[model]
    el('car-engine').textContent = `${spec.engine} · ${spec.character}`
    bars(el('car-bars'))
    el('chosen-course').textContent =
      trackText(race.circuit.name) + (race.circuit.reversed ? ` · ${tr('反向')}` : '')
    const start = race.trial
      ? tr('开始计时')
      : race.tour
        ? pick('开始巡游', 'Start drive')
        : tr('开始比赛')
    el('car-start').innerHTML = `${icon('race')}${start}`
    const host = el('turntable')
    hooks.display(driver, host)
    // The showroom just rendered the player's actual paint. Reuse that
    // frame for the selected tile without creating another WebGL context.
    const frame = host.querySelector('canvas')
    const ctx = swatch.getContext('2d')
    if (frame && ctx && frame.width && frame.height) {
      // Crop transparent margins when the viewport is very tall or very wide.
      const scale = Math.max(
        swatch.height / frame.height,
        Math.min(swatch.width / frame.width, (swatch.height * 1.55) / frame.height),
      )
      const w = frame.width * scale
      const h = frame.height * scale
      ctx.clearRect(0, 0, swatch.width, swatch.height)
      ctx.drawImage(frame, (swatch.width - w) / 2, (swatch.height - h) / 2, w, h)
      root.querySelector(`[data-car="${model}"]`)?.append(swatch)
      rememberPhoto(driver, model, race.cars[driver])
    }
    showPhotos()
  }
  function update(screen: Screen, next: Race) {
    race = next
    if (page === 'cars' && screen !== 'cars') {
      for (const cache of photos) {
        for (const { url } of cache.values()) if (url) URL.revokeObjectURL(url)
        cache.clear()
      }
    }
    root.hidden = screen === 'grid'
    if (screen === 'grid') {
      if (page) root.replaceChildren()
      items = []
      swatch.remove()
      page = undefined
      return
    }
    const fresh = page !== screen
    if (fresh) {
      page = screen
      filter = 'all'
      root.innerHTML = pageMarkup(page)
      root.setAttribute(
        'aria-label',
        page === 'tracks' ? tr('选择赛道') : pick('选择赛车', 'Choose your car'),
      )
    }
    if (driver >= race.humans) driver = 0
    if (page === 'tracks') drawTrack()
    else drawCar()
    updateRail(fresh)
  }
  function step(delta: number) {
    if (items.length < 2) return
    const item = items[(current + delta + items.length) % items.length]
    item.click()
  }
  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button')
    if (!button || !page) return
    const d = button.dataset
    if (d.filter) {
      filter = d.filter
      const selected = root.querySelector<HTMLButtonElement>('.choice-card[aria-pressed="true"]')
      if (filter !== 'all' && filter !== selected?.dataset.class) {
        root.querySelector<HTMLButtonElement>(`.choice-card[data-class="${filter}"]`)?.click()
      } else updateRail(true)
    } else if (d.track !== undefined || d.reverse !== undefined) {
      hooks.chooseTrack(
        d.track === undefined ? race.circuit.index : Number(d.track),
        d.reverse === undefined ? race.circuit.reversed : d.reverse === 'true',
      )
    } else if (d.driver !== undefined) {
      driver = d.driver === '1' ? 1 : 0
      drawCar()
      updateRail()
    } else if (d.car) hooks.chooseCar(driver, d.car as Model)
    else
      switch (button.id) {
        case 'prev-item':
          step(-1)
          break
        case 'next-item':
          step(1)
          break
        case 'event-options':
          hooks.options()
          break
        case 'car-tune':
          hooks.garage(driver, 'tuning')
          break
        case 'car-paint':
          hooks.garage(driver, 'appearance')
          break
        case 'grid-preview':
          hooks.navigate('grid')
          break
        case 'track-next':
          hooks.navigate('cars')
          break
        case 'car-back':
          hooks.navigate('tracks')
          break
        case 'car-start':
          hooks.start()
          break
      }
  })
  root.addEventListener(
    'wheel',
    (event) => {
      if (
        !(event.target as Element).closest('#choice-rail') ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX)
      )
        return
      const rail = el('choice-rail')
      rail.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 26 : 1)
      event.preventDefault()
    },
    { passive: false },
  )
  function keyboard(event: KeyboardEvent) {
    if (!page || event.defaultPrevented || event.isComposing) return
    const { code } = event
    if (code === 'Escape' && page === 'cars') {
      event.preventDefault()
      hooks.navigate('tracks')
    }
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      if ((event.target as HTMLElement).closest('canvas,select,input')) return
      event.preventDefault()
      step(code === 'ArrowLeft' ? -1 : 1)
      if ((event.target as HTMLElement).closest('.choice-card'))
        items[current].focus({ preventScroll: true })
    }
    if (code === 'Enter' || code === 'Space') {
      if (event.repeat) {
        event.preventDefault()
        return
      }
      if ((event.target as HTMLElement).closest('button,a,input,select')) return
      event.preventDefault()
      primary().click()
    }
  }
  return { update, keyboard, primary, gridIntro: (grid: Race) => gridIntro(grid, backdrop) }
}
