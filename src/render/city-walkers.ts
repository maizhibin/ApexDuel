import * as THREE from 'three'
import { type Circuit, clamp, type Point } from '../game/circuit.ts'
import { busStops } from '../game/city-data.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest, hangzhouPlaces } from '../game/hangzhou.ts'
import type { Race } from '../game/race.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, seeded, type XYZ } from './graphics.ts'
import type { Surfaces } from './surfaces.ts'

type Pose = 'walk' | 'seat' | 'photo' | 'wait'
type Marker = Point & { y: number; heading: number }
type Person = Marker & {
  pose: Pose
  reach: number
  phase: number
  scale: number
  pace: number
  style: number
}
const coats = [0xe5b059, 0xd97862, 0x438586, 0xf7ebd0, 0x476587, 0x56afa5, 0xba6077, 0xede2cb, 0x6d95aa]
const trousers = [0x273243, 0x374451, 0x565048, 0x354864]
const skin = [0xd7976e, 0xe6ae80, 0xc98a61, 0xf0b78c]

// Use small, surveyed clearings and the outer strip of pavement. The short
// out-and-back paths are straight chords, so check the entire swept path,
// including the end turns, before admitting a walker. Never scan scene meshes.
export function visitorLayout(c: Circuit) {
  const people: Person[] = []
  const benches: Marker[] = []
  const net = streetNetwork()
  const rand = seeded(71917)
  const stops: { s: number; side: number }[] = []
  const clear = (p: Marker, reach: number) => {
    const dx = Math.sin(p.heading),
      dz = Math.cos(p.heading)
    const paved = p.y > 0
    for (let d = -reach; d <= reach; d += 1) {
      const x = p.x + d * dx,
        z = p.z + d * dz
      if (net.nearest(x, z).edge < 3.2 || hangzhouInWater(x, z)) return false
      const { s, distance } = hangzhouNearest(x, z)
      if (c.heightAt(s) > 0.01 || distance < 10.16 || (paved && distance > 11.08)) return false
      if (!paved && distance < 12.5) return false
      for (const side of [-1, 1])
        if (hangzhouInWater(x + dz * 0.57 * side, z - dx * 0.57 * side)) return false
    }
    return true
  }
  function add(p: Marker, pose: Pose, reach = 0) {
    if (!clear(p, reach)) return
    const person = {
      ...p,
      pose,
      reach,
      phase: rand() * 31,
      scale: pose === 'seat' ? 1 : 0.91 + rand() * 0.14,
      pace: 0.91 + rand() * 0.36,
      style: Math.floor(rand() * 252),
    }
    people.push(person)
    return person
  }
  // Match the shelters in city-signs. Sit on the existing wooden seat and
  // leave the timetable, support posts, kerb and boarding space unobstructed.
  for (const [, x, z] of busStops) {
    const { s } = hangzhouNearest(x, z)
    const p = c.at(s)
    const side = (z - p.z) * p.tx - (x - p.x) * p.tz < 0 ? -1 : 1
    const q = c.at(s, side * 9.63)
    if (
      q.height >= 0.12 ||
      net.nearest(q.x, q.z).edge <= 5 ||
      stops.some((a) => a.side === side && Math.abs(a.s - s) < 65)
    )
      continue
    stops.push({ s, side })
    const heading = Math.atan2(p.tz * side, -p.tx * side)
    const seat = c.at(s - side * 1.39, side * 10.43)
    add({ ...seat, y: 0.125, heading }, 'seat')
    if (stops.length % 3 !== 1) {
      const waiting = c.at(s + side * 4.83, side * 10.68)
      add({ ...waiting, y: 0.125, heading: heading + 0.61 }, 'wait')
    }
  }
  for (const s of [
    157, 634, 735, 814, 923, 1103, 1748, 2055, 2901, 3156, 3266, 3391, 3526, 3833, 4520, 4952, 5148,
    5253, 5310, 5476, 5760, 5922, 5999, 6088, 6162, 6288, 6492, 6693, 7012, 7320, 7900, 8310, 8901,
    10058, 10272, 10367, 10503, 10780, 10892, 10966, 11146, 11361, 11486, 12064,
  ]) {
    const side = s === 10892 || s === 10966 || s === 6288 || s === 157 ? -1 : 1
    if (stops.some((a) => a.side === side && Math.abs(a.s - s) < 16)) continue
    const p = c.at(s, side * 10.68)
    const heading = Math.atan2(p.tx, p.tz)
    add({ ...p, y: 0.125, heading }, 'walk', s > 1020 && s < 5140 ? 6 : 8)
  }
  // Visitors face across the lake or towards a tower rather than the traffic.
  for (const [s, d, name, seat] of [
    [662, 10.72, '断桥', false],
    [810, 14.5, '断桥', true],
    [3150, 15.3, '集贤亭', true],
    [3182, 16, '集贤亭', false],
    [3205, 14.1, '集贤亭', true],
    [5267, 15.3, '夕影亭', true],
    [5290, 13.9, '夕影亭', false],
    [5336, 14.4, '夕影亭', true],
    [5878, 15.7, '雷峰塔', true],
    [5898, 22, '雷峰塔', false],
    [5934, 16.3, '雷峰塔', true],
    [6153, 16.6, '雷峰塔', true],
    [6184, 16.8, '雷峰塔', false],
    [6308, -13.6, '南屏晚钟', false],
    [10251, 14.7, '曲院风荷', true],
    [10912, -15.5, '岳王庙', false],
    [11042, 14.5, '西泠桥', true],
    [11465, 16.2, '西泠桥', false],
  ] as const) {
    const target = hangzhouPlaces.find((p) => p.name === name)
    if (!target) continue
    const p = c.at(s, d)
    const y = Math.abs(d) < 11.45 ? 0.125 : -0.06
    const heading = Math.atan2(target.x - p.x, target.z - p.z)
    const marker = { x: p.x, z: p.z, y, heading }
    if (seat) {
      if (!clear({ ...marker, heading: heading + Math.PI / 2 }, 2)) continue
      benches.push(marker)
      add({ ...marker, x: p.x - 0.49 * Math.cos(heading), z: p.z + 0.49 * Math.sin(heading) }, 'seat')
    } else add(marker, 'photo')
  }
  for (const [s, d] of [
    [3166, 27],
    [3191, 34],
    [5324, 15],
    [5886, 30],
    [5907, 38],
    [6159, 32],
    [6187, 24],
    [10950, -19],
    [34, -10.68],
    [73, 10.68],
  ]) {
    const p = c.at(s, d)
    const heading = Math.atan2(p.tx, p.tz)
    const walker = add({ ...p, y: Math.abs(d) < 11.45 ? 0.125 : -0.06, heading }, 'walk', 9)
    // A few pairs keep pace together, with room to turn and open umbrellas.
    if (walker && (s === 3166 || s === 5886 || s === 6159)) {
      const friend = {
        ...walker,
        x: p.x - p.tz * 1.57,
        z: p.z + p.tx * 1.57,
        style: walker.style + (s === 5886 ? 5 : 2),
        phase: walker.phase + 0.39,
        scale: 1.94 - walker.scale,
      }
      if (clear(friend, friend.reach)) people.push(friend)
    }
  }
  return { people, benches }
}

function parkSeat(b: Batch, p: Marker) {
  const dx = Math.sin(p.heading),
    dz = Math.cos(p.heading)
  const pt = (x: number, y: number, z: number): XYZ => [
    p.x + x * dz + z * dx,
    p.y + y,
    p.z - x * dx + z * dz,
  ]
  const rail = '#263c39',
    wood = '#a8693c'
  for (const side of [-1, 1]) {
    const x = 0.87 * side
    b.beam(pt(x, 0, -0.19), pt(x, 0.97, -0.38), 0.061, rail)
    b.beam(pt(x, 0, 0.2), pt(x, 0.44, 0.2), 0.06, rail)
    b.beam(pt(x, 0.43, -0.25), pt(x, 0.43, 0.27), 0.081, rail)
    b.beam(pt(x, 0.67, -0.31), pt(x, 0.67, 0.21), 0.055, rail)
    b.beam(pt(x, 0.46, 0.2), pt(x, 0.67, 0.2), 0.052, rail)
  }
  for (let i = 0; i < 4; i++) b.box(pt(0, 0.49, -0.18 + i * 0.128), 2.09, 0.068, 0.114, wood, -p.heading)
  for (let i = 0; i < 3; i++)
    b.box(pt(0, 0.601 + i * 0.124, -0.26 - i * 0.028), 2.09, 0.108, 0.061, wood, -p.heading)
}

// Four batches on dry days, one extra for the open umbrellas. Only upload
// the active prefix of each buffer, shared between both drivers.
function figures(group: THREE.Group, shadow: THREE.Material, capacity: number) {
  const material = new THREE.MeshLambertMaterial()
  const uploads: (() => void)[] = []
  function pool(geometry: THREE.BufferGeometry, n: number, mat: THREE.Material = material) {
    const mesh = new THREE.InstancedMesh(geometry, mat, n * capacity)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(3 * n * capacity),
      3,
    ).setUsage(THREE.DynamicDrawUsage)
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
      const range = { start: 0, count: 0 }
      uploads.push(() => {
        if (!mesh.count) return
        range.count = mesh.count * attribute.itemSize
        attribute.updateRanges[0] = range
        attribute.needsUpdate = true
      })
    }
    geometry.addEventListener('dispose', () => mesh.dispose())
    group.add(mesh)
    return mesh
  }
  const oval = pool(new THREE.SphereGeometry(0.5, 7, 5), 7)
  const tube = pool(new THREE.CylinderGeometry(0.45, 0.5, 1, 6), 11)
  const box = pool(new THREE.BoxGeometry(), 9)
  const feet = pool(new THREE.CircleGeometry(0.5, 9).rotateX(-Math.PI / 2), 1, shadow)
  const profile = [
    [0, 0.21],
    [0.55, 0.06],
    [0.674, 0],
    [0.534, 0.135],
    [0.267, 0.236],
    [0, 0.274],
  ]
  const umbrella = pool(
    new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      9,
    ),
    1,
  )
  const pools = [oval, tube, box, feet, umbrella]
  const marker = new THREE.Matrix4(),
    part = new THREE.Matrix4(),
    world = new THREE.Matrix4()
  const pos = new THREE.Vector3(),
    size = new THREE.Vector3(),
    axis = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0)
  const turn = new THREE.Quaternion()
  const palette = new Map<number, THREE.Color>()
  function piece(
    m: THREE.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    align = false,
  ) {
    if (!align) turn.identity()
    part.compose(pos.set(x, y, z), turn, size.set(w, h, d))
    world.multiplyMatrices(marker, part)
    m.setMatrixAt(m.count, world)
    let tint = palette.get(color)
    if (!tint) {
      tint = new THREE.Color(color)
      palette.set(color, tint)
    }
    m.setColorAt(m.count, tint)
    m.count++
  }
  function limb(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    w: number,
    r: number,
    color: number,
  ) {
    axis.set(x - u, y - v, z - w)
    const length = axis.length()
    turn.setFromUnitVectors(up, axis.normalize())
    piece(tube, (x + u) / 2, (y + v) / 2, (z + w) / 2, r, length + 0.047, r, color, true)
  }
  function draw(a: Person, t: number, motion: boolean, wet: boolean) {
    const seat = a.pose === 'seat',
      photo = a.pose === 'photo'
    const style = a.style
    const time = t + a.phase
    const duration = (2 * a.reach) / a.pace
    const cycle = duration + 1.48
    const k = time % (2 * cycle)
    const sign = k < cycle ? 1 : -1
    const local = k % cycle
    const u = clamp((local - duration) / 1.48, 0, 1)
    const step = motion && a.reach ? clamp(Math.min(local, duration - local) * 3.8, 0, 1) : 0
    const yaw = a.heading + (a.reach ? Math.PI * ((sign < 0 ? 1 : 0) + u * u * (3 - 2 * u)) : 0)
    const distance = sign * (Math.min(local, duration) * a.pace - a.reach)
    const x = a.x + Math.sin(a.heading) * distance,
      z = a.z + Math.cos(a.heading) * distance
    const wave = Math.sin(time * 1.68)
    const angle = local * a.pace * 5.44
    const stride = Math.cos(angle) * step,
      lift = Math.sin(angle) * step
    const coat = coats[style % coats.length],
      pants = trousers[style % 4],
      face = skin[(style >> 2) % 4]
    const cover = wet && !photo && (seat ? a.y < 0 : style % 3 !== 0)
    marker.makeRotationY(yaw).scale(size.setScalar(a.scale)).setPosition(x, a.y, z)
    const hip = seat ? (a.y > 0 ? 0.612 : 0.585) : 0.889 + 0.032 * lift * lift
    const shoulder = hip + 0.466 + wave * 0.009
    const lean = seat ? 0.033 : photo ? 0.074 : 0.031 * step
    const hold = photo ? clamp(0.75 + 0.69 * Math.sin(time * 0.59), 0, 1) : 0
    if (seat && a.y < 0) piece(feet, 0.49, 0.012, 0.08, 2.43, 1, 1.31, 0x172121)
    else piece(feet, 0, 0.012, seat ? 0.33 : 0, 0.67, 1, 0.89, 0x172121)
    piece(oval, 0, hip, 0, 0.385, 0.208, 0.26, pants)
    piece(tube, 0, hip + 0.217, lean * 0.55, 0.446, 0.55, 0.301, coat)
    piece(oval, 0, shoulder - 0.027, lean, 0.508, 0.192, 0.294, coat)
    piece(tube, 0, shoulder + 0.1, lean, 0.115, 0.154, 0.121, face)
    const head = shoulder + 0.255
    const gaze = photo ? 0 : 0.028 * wave
    piece(oval, gaze, head, lean + 0.029, 0.231, 0.285, 0.255, face)
    piece(oval, gaze, head + 0.065, lean - 0.009, 0.251, 0.228, 0.274, 0x372c29)
    if (style % 4 === 1) {
      piece(oval, gaze, head - 0.035, lean - 0.118, 0.242, 0.335, 0.145, 0x372c29)
    } else if (style % 3 === 1) {
      piece(oval, gaze, head + 0.119, lean, 0.279, 0.155, 0.296, coat)
      piece(box, gaze, head + 0.088, lean + 0.11, 0.244, 0.022, 0.23, coat)
    }
    if (!seat && style % 2 === 0) {
      piece(box, 0, shoulder - 0.172, -0.153, 0.301, 0.397, 0.184, 0x604738)
      piece(box, 0, shoulder - 0.249, -0.253, 0.23, 0.124, 0.044, 0x825d45)
    }
    const phone = shoulder - 0.24 + 0.451 * hold
    for (let s = -1; s <= 1; s += 2) {
      piece(box, gaze + 0.046 * s, head + 0.012, lean + 0.144, 0.022, 0.019, 0.021, 0x443331)
      const foot = seat ? 0.511 : 0.293 * stride * s
      const ankle = 0.098 + Math.max(0, -s * lift) * 0.107
      const knee = seat ? 0.431 : 0.5 * foot + 0.058 + Math.max(0, -s * lift) * 0.185
      const ky = seat ? 0.527 : 0.5 * (hip + ankle)
      limb(0.092 * s, hip, 0, 0.108 * s, ky, knee, 0.163, pants)
      limb(0.108 * s, ky, knee, 0.113 * s, ankle, foot, 0.126, pants)
      piece(
        box,
        0.113 * s,
        ankle - 0.045,
        foot + 0.053,
        0.133,
        0.102,
        0.247,
        style % 3 ? 0x383838 : 0xf2ebce,
      )
      const grip = cover && s === 1
      const elbow = seat || photo || grip ? 0.145 + hold * 0.136 : -0.143 * s * stride - 0.053
      const elbowY = shoulder - 0.264 + hold * 0.158
      const hand = photo ? phone : grip ? shoulder - 0.072 : seat ? hip + 0.135 : shoulder - 0.563
      const hx = photo ? 0.105 * s : grip ? 0.165 : seat ? 0.141 * s : 0.256 * s
      const hz = photo ? 0.446 : grip ? 0.22 : seat ? 0.378 : 0.077 - s * stride * 0.243
      limb(0.205 * s, shoulder, lean, 0.257 * s, elbowY, elbow, 0.119, coat)
      limb(0.257 * s, elbowY, elbow, hx, hand, hz, 0.092, style % 3 ? coat : face)
      piece(oval, hx, hand, hz, 0.101, 0.121, 0.105, face)
    }
    if (photo) {
      piece(box, 0, phone, 0.448, 0.211, 0.123, 0.034, 0x23282a)
      piece(box, -0.059, phone + 0.018, 0.47, 0.039, 0.039, 0.011, 0xafc5d1)
    }
    if (cover) {
      const brim = shoulder + 0.524
      piece(tube, 0.165, brim - 0.183, 0.22, 0.021, 0.976, 0.021, 0x473d2e)
      piece(umbrella, 0.165, brim, 0.22, 1, 1, 1, coats[(style + 4) % coats.length])
    }
  }
  function reset() {
    for (const m of pools) m.count = 0
  }
  function finish() {
    for (const m of pools) m.visible = m.count > 0
    for (const upload of uploads) upload()
  }
  return { draw, reset, finish }
}

export function cityWalkers(map: THREE.Group, forward: Circuit, mat: Surfaces) {
  const { people, benches } = visitorLayout(forward)
  const visitors = new THREE.Group()
  visitors.name = 'city-walkers'
  map.add(visitors)
  const seats = sectors(visitors, mat.base, 160, 148)
  for (const p of benches) parkSeat(seats.at(p.x, p.z), p)
  const furniture = seats.finish()
  const group = figures(visitors, mat.shadow, people.length)
  return (focus: Point[], race: Race, motion: boolean) => {
    furniture(focus)
    group.reset()
    const time = motion ? race.elapsed : 0
    const wet = race.sky.rain > 0.26 || race.sky.snow
    for (const person of people) {
      for (const p of focus) {
        if ((person.x - p.x) ** 2 + (person.z - p.z) ** 2 > 145 ** 2) continue
        group.draw(person, time, motion, wet)
        break
      }
    }
    group.finish()
  }
}
