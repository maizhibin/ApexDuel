import { type Circuit, circuitFor, type Point, wrap } from '../game/circuit.ts'
import { returnToRing } from '../game/city-drive.ts'
import { trafficLevels } from '../game/city-options.ts'
import { streetNetwork } from '../game/city-streets.ts'
import {
  hangzhouDistance,
  hangzhouNearest,
  hangzhouPlaces,
  hangzhouRoadAt,
  hangzhouWater,
  lakeEntrances,
} from '../game/hangzhou.ts'
import type { Car, Race } from '../game/race.ts'
import { type Rules, teams } from '../game/vehicles.ts'
import { english, pick, trackText } from '../i18n.ts'
import { icon } from './icons.ts'
import { mapText, northUp, streetDetail } from './street-map.ts'

export const cityTitle = pick('杭州西湖', 'West Lake')
export const mapTitle = pick('西湖巡游地图', 'West Lake map')
export const tourTitle = pick('自由巡游', 'Free drive')
const raceTitle = pick('环湖竞速', 'Lake race')
export const trafficLabel = {
  off: pick('关闭', 'Off'),
  light: pick('稀疏', 'Light'),
  normal: pick('适中', 'Normal'),
  heavy: pick('密集', 'Heavy'),
}
const series = pick('城市系列', 'City series')

export function cityEntry() {
  return `<span>${series} <i>01</i></span><strong>${cityTitle}</strong>${icon('right')}`
}

type CityOptions = NonNullable<Rules['city']>
export const osm = `<a class="osm-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>`
export function cityChoices(race: Race) {
  if (race.trial)
    return `<p class="city-options city-trial">${pick('计时赛仅开放主环线，关闭社会车流。', 'Time trials use the main loop without traffic.')}</p>`
  const { tour, traffic }: CityOptions = race.rules.city ?? {
    tour: race.circuit.series === 'city' ? race.tour : true,
    traffic: 'normal',
  }
  const choices = (name: string, choices: string[], labels: string[], selected: string) =>
    `<div class="choices ${name}">${choices.map((key, i) => `<label><input type="radio" name="${name}" value="${key}" ${selected === key ? 'checked' : ''}>${labels[i]}</label>`).join('')}</div>`
  return `<div class="city-options">
    <fieldset><legend>${pick('城市玩法', 'Drive mode')}</legend>
      ${choices('city-mode', ['tour', 'race'], [tourTitle, raceTitle], tour ? 'tour' : 'race')}
    </fieldset>
    <fieldset><legend>${pick('社会车流', 'Road traffic')}</legend>
      ${choices('traffic', [...trafficLevels], Object.values(trafficLabel), traffic)}
    </fieldset>
    <p class="tour-tip">${pick('沿环线看西湖，也可转入支路。暂停后可返回环线。', 'Follow the lake or explore side streets. Pause to return to the loop.')}</p>
  </div>`
}

const spots: Record<string, string> = {
  保俶塔: 'Baochu Pagoda',
  断桥残雪: 'Broken Bridge',
  集贤亭: 'Jixian Pavilion',
  柳浪闻莺: 'Orioles in the Willows',
  长桥: 'Long Bridge',
  雷峰塔: 'Leifeng Pagoda',
  花港观鱼: 'Flower Harbor',
  曲院风荷: 'Lotus Garden',
  岳王庙: 'Yue Fei Temple',
  西泠桥: 'Xiling Bridge',
}
const sites = hangzhouPlaces
  .filter((p) => Object.hasOwn(spots, p.name))
  .map((p) => ({ ...p, s: hangzhouNearest(p.x, p.z).s }))

export function roadName(car: Car, c: Circuit) {
  if (car.street?.road) return english ? car.street.en : car.street.road
  const road = hangzhouRoadAt(car.distance, c.reversed)
  return english ? road.en : road.name
}

export function sightseeing(car: Car, c: Circuit) {
  if (!car.street || car.street.road) return ''
  const s = hangzhouDistance(car.distance, c.reversed)
  const site = sites.find((p) => Math.abs(wrap(p.s - s + c.length / 2, c.length) - c.length / 2) < 110)
  return site ? (english ? spots[site.name] : site.name) : ''
}

// North-up in both directions. Convert from the same local metre axes as the
// Hangzhou projection. Keep the mini-map static while only the cars move.
function project(p: Point, sign = 1) {
  const [east, south] = northUp(p.x * sign, p.z * sign)
  return [88 + (east - 150) * 0.0215, 62 + (south - 1400) * 0.0215]
}

let backdrop = ''
function line(points: Point[]) {
  return (
    'M' +
    points
      .map((p) =>
        project(p)
          .map((x) => x.toFixed(1))
          .join(','),
      )
      .join('L')
  )
}
function layers(c: Circuit) {
  if (backdrop) return backdrop
  const ring = circuitFor(c.index)
  const water = hangzhouWater
    .map(({ outer, holes }) => [outer, ...holes].map((ps) => `${line(ps)}Z`).join(''))
    .join('')
  const roads = streetNetwork()
    .ways.map(({ points }) => line(points))
    .join('')
  const route = `${line(ring.samples.filter((_, i) => i % 14 === 0))}Z`
  backdrop = `<path d="${water}" fill="#2d8eab" fill-rule="evenodd"/>
    <path d="${roads}" stroke="#95a9b8" stroke-width=".58" opacity=".62" fill="none"/>
    <path d="${route}" stroke="#07161f" stroke-width="4.2" fill="none"/>
    <path d="${route}" fill="none" stroke="#fbe5a4" stroke-linejoin="round" stroke-width="2.25"/>`
  return backdrop
}

export function cityMap(c: Circuit, count = 0) {
  const sign = c.reversed ? -1 : 1
  const pos = (distance: number, offset = 0, world?: Point) =>
    project(world ?? c.at(distance, offset), sign)
  const [x, y] = pos(0)
  const svg = `<svg class="circuit lake-map" viewBox="0 0 176 124" aria-hidden="true">
    ${layers(c)}
    <path d="M-3 -4L5 0L-3 4Z" transform="translate(${x} ${y}) rotate(-44) scale(${sign})" fill="var(--yellow)" stroke="#101724" stroke-width=".8"/>
    ${Array.from({ length: count }, (_, i) => `<path class="map-heading" d="M-5 -5L0 -15L5 -5Z" fill="${teams[i].color}" stroke="white" stroke-width="1.5" visibility="hidden"/>`).join('')}
    ${Array.from({ length: count }, (_, i) => count - 1 - i)
      .map(
        (i) =>
          `<circle id="dot-${i}" style="fill:${teams[i].color}" r="${i === 0 || count === 2 ? 6.2 : 4.9}"/>`,
      )
      .join('')}
    </svg>`
  return { svg, pos }
}

export function cityCard(c: Circuit, selected: Circuit) {
  return `<div class="city-card">
    <label class="layout destination">
      <input type="radio" name="layout" value="${c.index}" ${selected.index === c.index ? 'checked' : ''}>
      <span class="issue">${series} <b>01</b>　/　HANGZHOU</span>
      <strong>${trackText(c.name)}</strong>
      <span class="route">${(c.length / 1000).toFixed(2)} km　·　${pick('北山街 · 南山路 · 杨公堤', 'Beishan St · Nanshan Rd · Yanggong Causeway')}</span>
      ${cityMap(c).svg}
    </label>
    ${osm}
  </div>`
}

// Forward metre marks are intentionally independent of the chosen direction.
// These are road viewpoints, never the actual footprints of heritage sites.
const stops = [
  { s: 610, label: pick('断桥残雪', 'Broken Bridge'), site: '断桥残雪', height: 11 },
  { s: 2540, label: pick('延安路', 'Yan’an Road'), site: '', height: 0 },
  { s: 5280, label: pick('长桥公园', 'Long Bridge Park'), site: '夕影亭', height: 11 },
  { s: 5850, label: pick('雷峰夕照', 'Leifeng Pagoda'), site: '雷峰塔', height: 98 },
  { s: 8900, label: pick('杨公堤', 'Yanggong Causeway'), site: '', height: 0 },
  { s: 10917, label: pick('岳王庙', 'Yue Fei Temple'), site: '岳王庙', height: 18 },
  { s: 24, label: pick('西博会博物馆', 'Expo Museum'), site: lakeEntrances.expo, height: 9 },
  { s: 4103, label: pick('钱王祠', 'Qianwang Temple'), site: lakeEntrances.qian, height: 10 },
  { s: 9606, label: pick('郭庄', 'Guo Villa'), site: lakeEntrances.guo, height: 6 },
]

export function jumpToStop(race: Race, id: number, stop: number) {
  const target = stops[stop],
    car = race.cars[id]
  if (!race.tour || !car?.street || !target) return false
  const reversed = race.circuit.reversed
  const origin = hangzhouDistance(target.s, reversed)
  if (!returnToRing(race, car, origin)) return false
  const site =
    typeof target.site === 'string' ? hangzhouPlaces.find((p) => p.name === target.site) : target.site
  if (site) {
    const sign = reversed ? -1 : 1
    car.street.lookout = { x: sign * site.x, z: sign * site.z, height: target.height }
  }
  return true
}

const realScenes = [
  {
    title: pick('雷峰塔与西湖', 'Leifeng Pagoda'),
    credit: 'miyou_ 77',
    id: 'view-of-the-west-lake-and-the-leifeng-pagoda-in-hangzhou-china-20700881',
  },
  {
    title: pick('湖畔秋色', 'Autumn by the lake'),
    credit: 'miyou_ 77',
    id: 'view-of-autumnal-trees-and-a-crowded-street-near-the-west-lake-in-hangzhou-china-20700876',
  },
  {
    title: pick('湖山远眺', 'Hills across West Lake'),
    credit: 'Ninh Tien Dat',
    id: 'scenic-view-of-hangzhou-s-west-lake-and-mountains-29126482',
  },
]
function photoInfo(i: number) {
  const scene = realScenes[i]
  return `<span>${scene.title}</span><a href="https://www.pexels.com/photo/${scene.id}/" target="_blank" rel="noopener noreferrer">${scene.credit} / Pexels</a>`
}

export function dismissPhoto(dialog: HTMLDialogElement) {
  const expanded = dialog.querySelector<HTMLButtonElement>(
    '[data-cmd="open-photo"][aria-expanded="true"]',
  )
  if (!expanded) return false
  expanded.setAttribute('aria-expanded', 'false')
  expanded.focus({ preventScroll: true })
  return true
}

export function tourMap(race: Race) {
  const c = race.circuit
  const sign = c.reversed ? -1 : 1
  // Keep both player names visible when they start together, or when a
  // car is parked exactly on a numbered stop.
  const pins = stops.map((stop) => project(circuitFor(c.index).at(stop.s)))
  const current = race.cars
    .map((car, i) => {
      const [x, y] = project(car.street ?? c.at(car.distance, car.offset), sign)
      const color = teams[i].color
      const [u, v] = [0, 1, 2, 3, 4, 5, 6, 7]
        .map((n) => {
          const a = (n * 0.25 + 0.25 + i) * Math.PI
          return [x + Math.cos(a) * 10, y - Math.sin(a) * 10]
        })
        .find(
          ([u, v]) =>
            u > 31 &&
            u < 145 &&
            v > 9 &&
            v < 111 &&
            pins.every(([a, b]) => Math.hypot(u - a, v - b) > 8),
        ) ?? [x, y]
      pins.push([u, v])
      return `<g>
      <path d="M${x} ${y}L${u} ${v}" stroke="#fff" stroke-width=".65"/>
      <circle cx="${x}" cy="${y}" r="1.75" stroke="white" stroke-width=".32" fill="${color}"/>
      <g transform="translate(${u} ${v})"><circle r="3.5" stroke="white" stroke-width=".4" fill="${color}"/><text text-anchor="middle" y="1.05" fill="white" font-size="3" font-weight="bold">P${i + 1}</text></g>
    </g>`
    })
    .join('')
  const drivers = race.cars
    .map(
      (car) =>
        `<button type="button" data-cmd="map-driver" data-driver="${car.id}" aria-pressed="${car.id === 0}">P${car.id + 1} <span>${mapText(roadName(car, c))}</span></button>`,
    )
    .join('')
  const markers = stops
    .map((stop, i) => {
      const [x, y] = pins[i]
      return `<button type="button" data-cmd="pick-stop" data-stop="${i}" aria-label="${stop.label}" aria-pressed="false"
      style="left:${(x - 27) / 1.22}%;top:${(y - 5) / 1.14}%">${i + 1}</button>`
    })
    .join('')
  const options = stops
    .map(
      (stop, i) =>
        `<button type="button" data-cmd="pick-stop" data-stop="${i}" aria-pressed="false"><b>${i + 1}</b>${stop.label}</button>`,
    )
    .join('')
  return `<div class="atlas">
    <div class="atlas-map">
      <svg viewBox="27 5 122 114" aria-hidden="true">${layers(c)}
        <text class="water-label" x="86" y="65" font-size="4" fill="#d2f8ff" text-anchor="middle">${pick('西　湖', 'WEST LAKE')}</text>
        <path d="M38 14l-1.6 5 1.6-1 1.6 1Z" fill="#e6f1ff"/><text x="38" y="13" text-anchor="middle" fill="#fff" font-size="3">N</text>
        ${current}
      </svg>
      ${markers}
      <button type="button" data-cmd="map-zoom" aria-pressed="false">${pick('＋ 街区', '＋ Streets')}</button>
      ${osm}
    </div>
    <div class="atlas-plan">
      <div class="atlas-drivers">${drivers}</div>
      <div class="atlas-photo">
        <button type="button" data-cmd="open-photo" aria-expanded="false" aria-label="${pick('放大或收起西湖实景', 'Expand or collapse the West Lake photo')}">
          <span>${pick('西湖实景', 'West Lake photography')} ${icon('expand')}</span><b>01 / 03</b>
        </button>
        <button type="button" data-cmd="next-photo" aria-label="${pick('下一张实景照片', 'Next photo')}">${icon('right')}</button>
      </div>
      <div class="atlas-caption" aria-live="polite">${photoInfo(0)}</div>
      <div class="atlas-stops">${options}</div>
      <p>${pick('选择出发点，只移动选中的车。踩油门即可切回驾驶视角。', 'Move only the selected car. Accelerate to return to the driving view.')}</p>
      <button class="action" type="button" data-cmd="go-stop" disabled>${icon('right')} <span>${pick('从这里出发', 'Drive from here')}</span></button>
    </div>
  </div>`
}

function showStreets(dialog: HTMLDialogElement, race: Race, cmd: string, stop?: string) {
  const zoom = dialog.querySelector<HTMLButtonElement>('[data-cmd=map-zoom]')
  const map = zoom?.parentElement
  if (!zoom || !map) return
  if (cmd === 'map-driver') delete zoom.dataset.target
  if (stop !== undefined) zoom.dataset.target = stop
  map.querySelector('.street-detail')?.remove()
  if (cmd === 'map-zoom') {
    const expand = zoom.getAttribute('aria-pressed') !== 'true'
    zoom.setAttribute('aria-pressed', String(expand))
    zoom.textContent = expand ? pick('− 全图', '− Lake') : pick('＋ 街区', '＋ Streets')
  }
  if (zoom.getAttribute('aria-pressed') !== 'true') return
  const car = dialog.querySelector<HTMLElement>('[data-driver][aria-pressed=true]')
  const selected = stops[Number(zoom.dataset.target)]
  map.insertAdjacentHTML('afterbegin', streetDetail(race, Number(car?.dataset.driver ?? 0), selected?.s))
}

export function mapAction(dialog: HTMLDialogElement, race: Race, button: HTMLButtonElement) {
  const { cmd, driver, stop } = button.dataset
  if (cmd === 'map-driver' || cmd === 'pick-stop') {
    for (const node of dialog.querySelectorAll<HTMLElement>(`[data-cmd="${cmd}"]`)) {
      const chosen = cmd === 'map-driver' ? node.dataset.driver === driver : node.dataset.stop === stop
      node.setAttribute('aria-pressed', String(chosen))
    }
    if (stop !== undefined) {
      const submit = dialog.querySelector<HTMLButtonElement>('[data-cmd="go-stop"]')
      if (submit) submit.disabled = false
    }
    showStreets(dialog, race, cmd, stop)
  } else if (cmd === 'map-zoom') {
    showStreets(dialog, race, cmd)
  } else if (cmd === 'open-photo') {
    button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'))
  } else if (cmd === 'next-photo') {
    const photo = button.parentElement
    if (photo) {
      const next = (Number(photo.dataset.image ?? 0) + 1) % realScenes.length
      const info = dialog.querySelector('.atlas-caption')
      if (info) info.innerHTML = photoInfo(next)
      photo.dataset.image = String(next)
      const count = photo.querySelector('b')
      if (count) count.textContent = `0${next + 1} / 03`
    }
  } else if (cmd === 'go-stop') {
    const car = dialog.querySelector<HTMLElement>('[data-driver][aria-pressed=true]')
    const spot = dialog.querySelector<HTMLElement>('[data-stop][aria-pressed=true]')
    if (car && spot) return jumpToStop(race, Number(car.dataset.driver), Number(spot.dataset.stop))
  }
  return false
}
