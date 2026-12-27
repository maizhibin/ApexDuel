import { circuitFor, type Point } from '../game/circuit.ts'
import { buildingFootprints } from '../game/city-data.ts'
import { signalState, streetSignals } from '../game/city-signals.ts'
import { cityPoints, streetNetwork } from '../game/city-streets.ts'
import { trafficPoint } from '../game/city-traffic.ts'
import { hangzhouRoadAt, hangzhouWater } from '../game/hangzhou.ts'
import { geoFrame } from '../game/hangzhou-data.ts'
import type { Race } from '../game/race.ts'
import { teams } from '../game/vehicles.ts'
import { english } from '../i18n.ts'

const [, , , , sin, cos] = geoFrame

export function northUp(x: number, z: number) {
  return [x * cos - z * sin, x * sin + z * cos]
}

export function mapHeading(heading: number, reversed: boolean) {
  return ((heading + Math.atan2(sin, cos)) * 180) / Math.PI + (reversed ? 180 : 0)
}

export const mapText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

let blocks: Point[][] | undefined

// The map is paused, so sample the actual cars and signal clock once per
// selection. Use metre coordinates throughout, including the scale bar.
export function streetDetail(race: Race, driver: number, stop?: number) {
  const c = race.circuit
  const main = circuitFor(c.index)
  const sign = c.reversed ? -1 : 1
  const here = race.cars[driver].street
  if (!here) return ''
  const center = stop === undefined ? { x: sign * here.x, z: sign * here.z } : main.at(stop)
  function xy(p: Point, direction = 1) {
    return northUp(p.x * direction - center.x, p.z * direction - center.z).map(Math.round)
  }
  const inside = (p: Point, margin = 720) =>
    Math.abs(p.x - center.x) < margin && Math.abs(p.z - center.z) < margin
  const path = (points: Point[]) => `M${points.map((p) => xy(p).join(' ')).join('L')}`
  const water = hangzhouWater
    .map(({ outer, holes }) => [outer, ...holes].map((points) => `${path(points)}Z`).join(''))
    .join('')
  blocks ??= buildingFootprints.map(([, , data]) => cityPoints(data))
  const houses = blocks
    .filter((block) => inside(block[0], 800))
    .map((block) => `${path(block)}Z`)
    .join('')

  // Break distant spans rather than drawing chords across the lake.
  const labels: { name: string; x: number; y: number; priority: number }[] = []
  function label(p: Point, road: { name: string; en: string }, priority: number) {
    const [x, y] = xy(p)
    if (Math.abs(x) > 410 || Math.abs(y) > 325 || Math.hypot(x, y) < 96 || road.name === '支路') return
    labels.push({ name: english ? road.en : road.name, x, y, priority })
  }
  let ring = '',
    drawing = false
  for (let i = 0; i < main.samples.length; i += 8) {
    const p = main.samples[i]
    if (!inside(p)) {
      drawing = false
      continue
    }
    ring += (drawing ? 'L' : 'M') + xy(p).join(' ')
    drawing = true
    if (i % 40 === 0) label(p, hangzhouRoadAt(i * main.step), 2)
  }
  const streets = streetNetwork()
    .ways.filter((way) => way.points.some((p) => inside(p, 850)))
    .map((way) => {
      for (let i = 1; i < way.points.length; i++) {
        const a = way.points[i - 1],
          b = way.points[i]
        label({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, way, way.halfWidth / 10)
      }
      return `<path d="${path(way.points)}" stroke-width="${way.halfWidth * 2 + 5}"/>`
    })
    .join('')
  const cars = race.traffic
    .map((v) => {
      const [x, y] = xy(trafficPoint(c, v), sign)
      return Math.abs(x) < 455 && Math.abs(y) < 424 ? `<circle cx="${x}" cy="${y}" r="7"/>` : ''
    })
    .join('')
  const placed = [{ x: 0, y: 0, width: 68 }]
  const lights = streetSignals
    .map((light) => {
      const [x, y] = xy(main.at(light.s))
      if (Math.abs(x) > 444 || Math.abs(y) > 411) return ''
      placed.push({ x, y, width: 30 })
      const { lamp } = signalState(light, race.elapsed)
      const color = { green: '#51f19a', amber: '#ffd253', red: '#ff5960' }[lamp]
      return `<circle cx="${x}" cy="${y}" r="13" fill="${color}" stroke="#0a1522" stroke-width="6"/>`
    })
    .join('')

  const used = new Set<string>()
  const players = race.cars.map((car, i) => {
    const p = car.street
    if (!p) return ''
    const [x, y] = xy(p, sign)
    if (Math.abs(x) > 440 || Math.abs(y) > 407) return ''
    const angle = mapHeading(p.heading, c.reversed)
    const dx = i ? 62 : -62
    const dy = y > 340 ? -48 : 48
    const [sx, sy] = [
      [x + dx, y + dy],
      [x - dx, y + dy],
      [x + dx, y - dy],
      [x - dx, y - dy],
      [x, y + 2 * dy],
    ].find(
      ([a, b]) =>
        Math.abs(a) < 423 &&
        Math.abs(b) < 389 &&
        placed.every((p) => p.width !== 118 || Math.hypot(a - p.x, b - p.y) > 70),
    ) ?? [x, y]
    placed.push({ x: sx, y: sy, width: 118 })
    return `<g fill="${teams[i].color}" stroke="#fff" stroke-width="4">
    <path d="M${x} ${y}L${sx} ${sy}" stroke-width="3"/>
    <path transform="translate(${x} ${y}) rotate(${angle})" d="M0 -31 L20 20 0 12 -20 20Z"/>
    <circle cx="${sx}" cy="${sy}" r="33"/><text x="${sx}" y="${sy + 10}" font-size="31" fill="white" stroke="none">P${i + 1}</text></g>`
  })
  // Choose one readable label per road, with the main loop first.
  labels.sort((a, b) => b.priority - a.priority || a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y))
  let names = ''
  for (const { name, x, y, priority } of labels) {
    const width = name.length * (english ? 18 : 33) + 38
    if (
      used.has(name) ||
      Math.abs(x) + width / 2 > 450 ||
      placed.some((p) => Math.abs(x - p.x) < (width + p.width) / 2 && Math.abs(y - p.y) < 78)
    )
      continue
    placed.push({ x, y, width })
    used.add(name)
    names += `<text x="${x}" y="${y + 10}" fill="${priority > 1 ? '#ffe088' : '#dbeef4'}">${mapText(name)}</text>`
    if (used.size >= 8) break
  }
  const mark =
    stop === undefined
      ? ''
      : '<circle r="25" stroke="#ffdf6e" stroke-width="8" fill="#172634"/><circle r="9" fill="#ffdf6e"/>'
  return `<svg class="street-detail" viewBox="-460 -430 920 860" aria-hidden="true" text-anchor="middle" font-weight="700">
    <path d="${water}" fill="#206381" fill-rule="evenodd"/>
    <path d="${houses}" fill="#2a414f" stroke="#385464" stroke-width="1.6"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="#7698a8">${streets}
      <path d="${ring}" stroke="#132130" stroke-width="32"/>
      <path d="${ring}" stroke="#eac14c" stroke-width="21"/>
    </g>
    <g fill="#edf5f8" stroke="#112333" stroke-width="3">${cars}</g>
    ${lights}
    <g font-size="30" stroke="#102434" stroke-width="10" style="paint-order:stroke">${names}</g>
    ${mark}${players[1 - driver] ?? ''}${players[driver]}
    <g fill="#f4fbff" font-size="27">
    <path d="M-403 -399 l-17 49 17 -10 17 10Z"/><text x="-403" y="-316">N</text>
    <path d="M-419 370v17h100v-17" fill="none" stroke="#fff" stroke-width="5"/>
    <text x="-369" y="356">100 m</text></g>
  </svg>`
}
