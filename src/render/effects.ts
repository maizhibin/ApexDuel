import * as THREE from 'three'
import { asphaltEdge, clamp, wrap } from '../game/circuit.ts'
import { driverPose } from '../game/city-drive.ts'
import { wheelAngle } from '../game/dynamics.ts'
import type { Race } from '../game/race.ts'
import { paintTexture, seeded } from './graphics.ts'
import { tyreRadius, tyreWidth } from './wheels.ts'

type WheelRig = { group: THREE.Object3D; wheels: readonly THREE.Object3D[] }

function tyreMarks(scene: THREE.Group) {
  // Both cameras share one bounded, indexed batch. A pair of vertices at
  // each end stores the actual tilted footprint and the local mark density.
  const capacity = 1024
  const points = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(
    THREE.DynamicDrawUsage,
  )
  const colors = new THREE.BufferAttribute(new Uint8Array(capacity * 16), 4, true).setUsage(
    THREE.DynamicDrawUsage,
  )
  const indices = new Uint16Array(capacity * 6)
  for (let i = 0; i < capacity; i++) {
    const v = i * 4
    indices.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', points)
  geometry.setAttribute('color', colors)
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  const strips = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      color: 0x14171e,
      side: THREE.DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  strips.frustumCulled = false
  scene.add(strips)
  const saved: { centre: THREE.Vector3; across: THREE.Vector3; alpha: number }[] = []
  let cursor = 0
  let sent = 0
  function reset() {
    saved.length = 0
    strips.visible = false
    geometry.setDrawRange(0, 0)
    cursor = sent = 0
  }
  function end(
    i: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    alpha: number,
  ) {
    points.setXYZ(i, x + dx, y + dy, z + dz)
    points.setXYZ(i + 1, x - dx, y - dy, z - dz)
    colors.setXYZW(i, 1, 1, 1, alpha)
    colors.setXYZW(i + 1, 1, 1, 1, alpha)
  }
  function stop(id: number) {
    if (saved[id]) saved[id].alpha = 0
  }
  function mark(
    id: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    alpha: number,
  ) {
    saved[id] ??= { centre: new THREE.Vector3(), across: new THREE.Vector3(), alpha: 0 }
    const last = saved[id]
    const p = last.centre,
      u = last.across
    if (last.alpha) {
      const length = (x - p.x) ** 2 + (z - p.z) ** 2
      if (length < 0.38 ** 2) return
      if (length < 8 ** 2) {
        const index = (cursor++ % capacity) * 4
        end(index, p.x, p.y, p.z, u.x, u.y, u.z, last.alpha)
        end(index + 2, x, y, z, dx, dy, dz, alpha)
      }
    }
    p.set(x, y, z)
    u.set(dx, dy, dz)
    last.alpha = alpha
  }
  function upload() {
    if (cursor === sent) return
    // Contiguous updates, split only if this frame wraps the ring.
    const start = sent % capacity,
      count = cursor - sent
    const tail = Math.min(count, capacity - start)
    for (const data of [points, colors]) {
      const stride = 4 * data.itemSize
      data.clearUpdateRanges()
      data.addUpdateRange(start * stride, tail * stride)
      if (count > tail) data.addUpdateRange(0, (count - tail) * stride)
      data.needsUpdate = true
    }
    sent = cursor
    geometry.setDrawRange(0, Math.min(cursor, capacity) * 6)
    strips.visible = true
  }
  return { reset, mark, stop, upload }
}

function mistTexture() {
  return paintTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.6, '#ffffff71')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
}
function dustCloud(scene: THREE.Group, map: THREE.Texture) {
  const count = 192
  const rand = seeded(7248)
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  )
  const colors = new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(
    THREE.DynamicDrawUsage,
  )
  const forces = Array.from({ length: count }, () => new THREE.Vector3())
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  const material = new THREE.PointsMaterial({
    size: 2.5,
    vertexColors: true,
    map,
    depthWrite: false,
    transparent: true,
  })
  const cloud = new THREE.Points(geometry, material)
  cloud.frustumCulled = false
  scene.add(cloud)
  let index = 0
  function emit(
    x: number,
    y: number,
    z: number,
    color: THREE.Color,
    intensity: number,
    lift: number,
    vx: number,
    vz: number,
  ) {
    const i = index++ % count
    positions.setXYZ(i, x, y + 0.15, z)
    colors.setXYZW(i, color.r, color.g, color.b, (0.26 + rand() * 0.38) * intensity)
    forces[i].set(vx + 3.5 * (rand() - 0.5), lift * (1.1 + rand() * 1.9), vz + 3 * (rand() - 0.5))
  }
  function advance(dt: number) {
    let visible = false
    const decay = Math.exp(-3.9 * dt)
    for (let i = 0; i < count; i++) {
      const alpha = colors.getW(i)
      if (!alpha) continue
      const v = forces[i]
      positions.setXYZ(
        i,
        positions.getX(i) + v.x * dt,
        positions.getY(i) + v.y * dt,
        positions.getZ(i) + v.z * dt,
      )
      colors.setW(i, alpha * decay < 0.003 ? 0 : alpha * decay)
      visible = true
    }
    cloud.visible = visible
    if (visible) {
      positions.needsUpdate = true
      colors.needsUpdate = true
    }
  }
  function reset() {
    index = 0
    colors.array.fill(0)
    cloud.visible = false
  }
  return { reset, emit, advance }
}

export function carEffects(scene: THREE.Scene, map: THREE.Texture = mistTexture()) {
  const layer = new THREE.Group()
  scene.add(layer)
  const tracks = tyreMarks(layer)
  const dust = dustCloud(layer, map)
  const smoke = new THREE.Color('#d9e2f0')
  const snow = new THREE.Color('#eef6ff')
  const spray = new THREE.Color('#b5cbdf')
  const soil = new THREE.Color('#deba82')
  const mud = new THREE.Color('#967d67')
  const patch = new THREE.Vector3()
  const across = new THREE.Vector3()
  let current: Race | undefined
  let previous = 0
  let lastPuff = 0
  return (race: Race, models: readonly WheelRig[], canAnimate: boolean, replay = false) => {
    // Seeking must neither carry future skid marks into the past nor
    // reset the live particle buffers when the paused race returns.
    layer.visible = !replay
    if (replay) return
    if (current !== race) {
      current = race
      tracks.reset()
      dust.reset()
      previous = lastPuff = 0
    }
    const dt = race.elapsed - previous
    previous = race.elapsed
    if (dt <= 0) return
    const puff = canAnimate && race.elapsed - lastPuff >= 1 / 30 - 1e-6
    if (puff) lastPuff = race.elapsed
    const { circuit, sky } = race
    const exposure = sky.night ? 0.6 : sky.dusk ? 0.81 : 1
    const theme = circuit.theme
    const grassy = theme !== 'harbor' && theme !== 'canyon'
    const wet = sky.water
    for (const car of race.cars) {
      if (car.finish !== null) continue
      const p = driverPose(circuit, car)
      const heading = Math.atan2(p.tx, -p.tz) + car.yaw
      const co = Math.cos(heading),
        si = Math.sin(heading)
      const { wheels, group } = models[car.id]
      const speed = Math.abs(car.speed)
      const roll = clamp((speed - 5) / 15, 0, 1)
      const spraySpeed = clamp((speed - 8) / 36, 0, 1)
      const body = car.model === 'formula' ? undefined : car.spec
      for (let axle = 0; axle < 2; axle++) {
        const front = axle === 0
        const width = tyreWidth(body, front)
        const radius = tyreRadius(body, front)
        const locked = front ? car.frontLock : car.rearLock
        const scrub = front ? car.frontScrub : car.rearScrub
        // Neither brake lights nor ABS intervention alone imply sliding.
        // A driven rear wheel may smoke on launch before the car rolls.
        const skid = roll * clamp(Math.max((locked - 0.16) / 0.74, (scrub - 0.105) / 0.165), 0, 1)
        const spin = front ? 0 : clamp((car.wheelspin - 0.18) / 0.72, 0, 1)
        const slip = Math.max(skid, spin)
        const rolling = clamp((speed - 1.5) / 5, 0, 1)
        const mark =
          rolling * (sky.snow ? (front ? 0.16 : 0.11) + slip * 0.1 : slip * 0.31 * (1 - wet) ** 2)
        for (let i = 0; i < 2; i++) {
          const id = car.id * 4 + axle * 2 + i
          const side = i * 2 - 1
          // Use the posed hub, including yaw, bank and suspension travel.
          // Flat offsets can miss the centre of a sliding tyre by 9 cm.
          const hub = wheels[2 * i + axle].position
          patch.set(hub.x, hub.y - radius, hub.z).applyQuaternion(group.quaternion)
          const offset = car.offset + patch.z * p.tx - patch.x * p.tz
          const edge = car.street ? asphaltEdge + car.street.edge : Math.abs(offset)
          const paint = edge + width * 0.5 < car.roadEdge && mark > 0.012
          if (!paint) tracks.stop(id)
          if (!paint && !puff) continue
          const along = (patch.x * p.tx + patch.z * p.tz) / (1 - p.bend * offset)
          const progress = wrap(car.distance + along, circuit.length)
          const verge =
            grassy &&
            edge > car.roadEdge + (car.kerb ? 1.23 : 0) &&
            progress > 76 &&
            progress < circuit.length - 123
          const powder = sky.snow || (verge && theme === 'fjord')
          // Rolling snow and water throw a plume even under no braking.
          // Low, wet mist supplants hot rubber as puddles build up.
          const lift = verge ? 0.85 : powder ? 0.72 : wet > 0.1 ? 0.54 : 1.22
          const plume = verge
            ? Math.max(roll, spin) * (0.72 - 0.23 * wet)
            : powder
              ? 0.36 * spraySpeed + 0.16 * slip
              : Math.max(wet * 0.56 * spraySpeed, 0.68 * slip ** 1.55 * (1 - wet) ** 3)
          if (!paint && plume < 0.036) continue
          const x = p.x + patch.x
          const z = p.z + patch.z
          // Surveyed joints may cut across the axle. Follow the apron under
          // that tyre instead of extending the axle chord across it.
          const road = circuit.surveyed ? circuit.at(progress, offset) : undefined
          const y = road?.height ?? group.position.y + patch.y
          if (paint) {
            const angle = front ? wheelAngle(car.rack, car.spec, hub.x) : 0
            across
              .set(Math.cos(angle), 0, Math.sin(angle))
              .applyQuaternion(group.quaternion)
              .multiplyScalar(width * 0.46)
            const { x: dx, z: dz } = across
            const dy = road
              ? (dx * p.tx + dz * p.tz) * p.grade + (dz * p.tx - dx * p.tz) * (road.bank ?? 0)
              : across.y
            tracks.mark(id, x, y + 0.023, z, dx, dy, dz, mark)
          }
          if (puff && plume >= 0.036) {
            const tint = powder ? snow : verge ? (wet > 0.35 ? mud : soil) : wet > 0.1 ? spray : smoke
            // Emit from the outside shoulder, where the tyre wake clears
            // the bodywork. Front lock-ups then remain visible in chase view.
            const shoulder = side * width * 0.44
            const outward = side * (2.05 + wet)
            const wake = car.speed * 0.12
            dust.emit(
              x - 0.27 * si + co * shoulder,
              y,
              z + 0.27 * co + si * shoulder,
              tint,
              exposure * plume * (front ? 0.87 : 1),
              lift,
              si * wake + co * outward,
              -co * wake + si * outward,
            )
          }
        }
      }
    }
    tracks.upload()
    if (canAnimate) dust.advance(dt)
    else dust.reset()
  }
}
