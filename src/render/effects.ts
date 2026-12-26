import * as THREE from 'three'
import { asphaltEdge, clamp, wrap } from '../game/circuit.ts'
import type { Race } from '../game/race.ts'
import { paintTexture, seeded } from './graphics.ts'

function tyreMarks(scene: THREE.Group) {
  // The last few hundred metres of rubber remain visible to both cameras.
  const capacity = 1024
  const points = new THREE.BufferAttribute(new Float32Array(capacity * 18), 3).setUsage(
    THREE.DynamicDrawUsage,
  )
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', points)
  const strips = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.27,
      color: 0x16151b,
      side: THREE.DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  strips.frustumCulled = false
  scene.add(strips)
  const saved: THREE.Vector3[] = []
  const marked: boolean[] = []
  let cursor = 0
  function reset() {
    marked.fill(false)
    geometry.setDrawRange(0, 0)
    cursor = 0
  }
  function mark(id: number, x: number, y: number, z: number, active: boolean) {
    saved[id] ??= new THREE.Vector3()
    const last = saved[id]
    const dx = x - last.x,
      dz = z - last.z
    const length = Math.hypot(dx, dz)
    if (length < 0.38 && active === marked[id]) return
    if (active && marked[id] && length < 8) {
      const index = (cursor++ % capacity) * 6
      const ox = (0.157 * dz) / length,
        oz = (-0.157 * dx) / length
      points.setXYZ(index, last.x + ox, last.y, last.z + oz)
      points.setXYZ(index + 1, last.x - ox, last.y, last.z - oz)
      points.setXYZ(index + 2, x + ox, y, z + oz)
      points.setXYZ(index + 3, x + ox, y, z + oz)
      points.setXYZ(index + 4, last.x - ox, last.y, last.z - oz)
      points.setXYZ(index + 5, x - ox, y, z - oz)
      points.needsUpdate = true
      geometry.setDrawRange(0, Math.min(cursor, capacity) * 6)
    }
    marked[id] = active
    last.set(x, y, z)
  }
  return { reset, mark }
}

function dustCloud(scene: THREE.Group) {
  const count = 110
  const rand = seeded(7248)
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  )
  const colors = new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(
    THREE.DynamicDrawUsage,
  )
  const forces = Array.from({ length: count }, () => new THREE.Vector3())
  const map = paintTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.6, '#ffffff71')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  const material = new THREE.PointsMaterial({
    size: 1.7,
    vertexColors: true,
    map,
    depthWrite: false,
    transparent: true,
  })
  const cloud = new THREE.Points(geometry, material)
  cloud.frustumCulled = false
  scene.add(cloud)
  const smoke = new THREE.Color('#d9e2f0')
  const soil = new THREE.Color('#deba82')
  let index = 0
  function emit(x: number, y: number, z: number, dirt: boolean, intensity: number) {
    const i = index++ % count
    positions.setXYZ(i, x, y + 0.15, z)
    const color = dirt ? soil : smoke
    colors.setXYZW(i, color.r, color.g, color.b, (0.18 + rand() * 0.3) * intensity)
    forces[i].set(3.5 * (rand() - 0.5), 0.6 + rand() * 1.4, 3 * (rand() - 0.5))
  }
  function advance(dt: number) {
    let visible = false
    for (let i = 0; i < count; i++) {
      const alpha = colors.getW(i)
      if (alpha < 0.003) continue
      const v = forces[i]
      positions.setXYZ(
        i,
        positions.getX(i) + v.x * dt,
        positions.getY(i) + v.y * dt,
        positions.getZ(i) + v.z * dt,
      )
      colors.setW(i, alpha * Math.exp(-4.5 * dt))
      visible = true
    }
    cloud.visible = visible
    if (visible) {
      positions.needsUpdate = true
      colors.needsUpdate = true
    }
  }
  function reset() {
    colors.array.fill(0)
    cloud.visible = false
  }
  return { reset, emit, advance }
}

export function carEffects(scene: THREE.Scene) {
  const layer = new THREE.Group()
  scene.add(layer)
  const tracks = tyreMarks(layer)
  const dust = dustCloud(layer)
  let current: Race | undefined
  let previous = 0
  let lastPuff = 0
  return (race: Race, canAnimate: boolean, replay = false) => {
    // Seeking must neither carry future skid marks into the past nor
    // reset the live particle buffers when the paused race returns.
    layer.visible = !replay
    if (replay) return
    if (current !== race) {
      current = race
      tracks.reset()
      dust.reset()
      previous = 0
      lastPuff = 0
    }
    const dt = race.elapsed - previous
    previous = race.elapsed
    if (dt <= 0) return
    const puff = canAnimate && race.elapsed - lastPuff > 0.033
    if (puff) lastPuff = race.elapsed
    for (const car of race.cars) {
      if (car.finish !== null) continue
      const p = race.circuit.at(car.distance, car.offset)
      const angle = Math.atan2(p.tx, -p.tz) + car.yaw
      const progress = wrap(car.distance, race.circuit.length)
      const co = Math.cos(angle),
        si = Math.sin(angle)
      const slip = car.braking ? 1 : car.skid
      for (const side of [-1, 1]) {
        const rear = car.spec.rear
        const x = p.x + co * 0.83 * side - si * rear,
          z = p.z + si * 0.83 * side + co * rear
        const y = p.height + ((x - p.x) * p.tx + (z - p.z) * p.tz) * p.grade
        const edge = Math.abs(car.offset + side * 0.83 - rear * Math.sin(car.yaw))
        const onGrass = edge > asphaltEdge + 1.2 && progress > 80 && progress < race.circuit.length - 125
        tracks.mark(
          car.id * 2 + Number(side > 0),
          x,
          y + 0.023,
          z,
          edge < asphaltEdge && car.speed > 9 && (slip > 0.65 || race.sky.snow),
        )
        const spray = (race.sky.snow ? 0.38 : race.sky.water * 0.65) * clamp((car.speed - 9) / 38, 0, 1)
        if (puff && (onGrass || slip > 0.44 || spray > 0.04) && car.speed > 8) {
          const strength = Math.max(spray, clamp(car.speed / 32, 0, 1) * (onGrass ? 1 : slip * 0.71))
          dust.emit(x - 0.31 * si, y, z + 0.31 * co, onGrass && !race.sky.snow, strength)
        }
      }
    }
    dust.advance(dt)
  }
}
