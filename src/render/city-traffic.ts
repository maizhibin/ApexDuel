import * as THREE from 'three'
import { type Circuit, wrap } from '../game/circuit.ts'
import { type StreetKind, streetBodies, type TrafficCar, trafficPoint } from '../game/city-traffic.ts'
import type { Conditions } from '../game/setup.ts'
import { paintTexture } from './graphics.ts'
import { distantStreetModel, streetModel, streetWheel } from './street-models.ts'

type Pose = Pick<
  TrafficCar,
  'id' | 'kind' | 'direction' | 'distance' | 'offset' | 'yaw' | 'speed' | 'braking' | 'branch'
>
type Watcher = { distance: number; street?: { x: number; z: number } }

const swatches = [
  0xe7edeb, 0x424c5b, 0x879698, 0x1b333d, 0x93413d, 0xd5c5a8, 0x41698d, 0xbbc9d1, 0x5b7363,
]
const rows = 32

// A single small atlas for both plate colors, taxi beacons and route boards.
// Numbers are generated in-game; no photographic plate or external font.
function lettering() {
  return paintTexture(256, 2048, (ctx) => {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let row = 0; row < rows; row++) {
      const y = row * 64
      const ev = row >= 18
      const number = (3791 + row * 613) % 10000
      const panel = ['#ffcf42', '#e8efec', '#121a21', '#f1f6f4'][row] ?? (ev ? '#86ea97' : '#1252bb')
      const ink = ['#151d28', '#11715e', '#ffb938', '#077d81'][row] ?? (ev ? '#14201d' : '#ffffff')
      const caption =
        ['TAXI', '环湖出租', '西 湖 环 线', '湖畔公交'][row] ??
        `浙A·${ev ? 'D' : ''}K${number.toString().padStart(4, '0')}`
      ctx.fillStyle = panel
      ctx.fillRect(0, y, 256, 64)
      ctx.fillStyle = ctx.strokeStyle = ink
      ctx.font = 'bold 48px sans-serif'
      ctx.fillText(caption, 128, y + 35, 234)
      if (row >= 4) ctx.strokeRect(4, y + 4, 248, 56)
    }
  })
}

function labels(parent: THREE.Group, capacity: number) {
  const geometry = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(
    THREE.DynamicDrawUsage,
  )
  const uv = new THREE.BufferAttribute(new Float32Array(capacity * 8), 2).setUsage(
    THREE.DynamicDrawUsage,
  )
  geometry.setAttribute('position', pos)
  geometry.setAttribute('uv', uv)
  const indices = []
  for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: lettering() }))
  mesh.frustumCulled = false
  parent.add(mesh)
  const point = new THREE.Vector3()
  let n = 0
  function add(model: ReturnType<typeof streetModel>, matrix: THREE.Matrix4, v: Pose) {
    const ev = v.kind === 'taxi' || v.kind === 'bus' || v.id % 3 === 0
    const plate = (ev ? 18 : 4) + (v.id % 14)
    for (const { position, face, width, height, row } of model.labels) {
      const r = row === -1 ? plate : row
      for (let j = 0; j < 4; j++) {
        const right = j === 1 || j === 2,
          up = j > 1
        const dx = right ? width / 2 : -width / 2
        point.fromArray(position)
        if (face === 'front' || face === 'back') point.x += face === 'back' ? dx : -dx
        else point.z += face === 'left' ? dx : -dx
        point.y += up ? height / 2 : -height / 2
        point.applyMatrix4(matrix)
        pos.setXYZ(n, point.x, point.y, point.z)
        uv.setXY(n++, right ? 0.998 : 0.002, 1 - (r + (up ? 0.02 : 0.98)) / rows)
      }
    }
  }
  function flush() {
    mesh.visible = n > 0
    geometry.setDrawRange(0, (n / 4) * 6)
    if (n) {
      for (const attr of [pos, uv]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, n * attr.itemSize)
        attr.needsUpdate = true
      }
    }
    n = 0
  }
  return { add, flush }
}

function poolTexture(shadow = false) {
  return paintTexture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    const tint = shadow ? '7,12,22' : '255,255,255'
    for (const [at, a] of shadow
      ? [
          [0, 0.88],
          [0.62, 0.73],
          [0.82, 0.44],
          [1, 0],
        ]
      : [
          [0, 1],
          [0.24, 0.46],
          [0.62, 0.12],
          [1, 0],
        ]) {
      gradient.addColorStop(at, `rgba(${tint},${a})`)
    }
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
}

function fleet(parent: THREE.Group, capacity: number) {
  const list: THREE.InstancedMesh[] = []
  function batch(geometry: THREE.BufferGeometry, material: THREE.Material, multiple = 1) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity * multiple)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.count = 0
    // disposeGroup releases geometry and material. The instance buffers
    // belong to the object itself and must leave with its unique geometry.
    geometry.addEventListener('dispose', () => mesh.dispose())
    list.push(mesh)
    parent.add(mesh)
    return mesh
  }
  const enamel = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.33,
    metalness: 0.33,
    side: THREE.DoubleSide,
  })
  const detail = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.37,
    metalness: 0.16,
    side: THREE.DoubleSide,
  })
  const models = new Map<StreetKind, ReturnType<typeof build>>()
  function build(kind: StreetKind) {
    const model = streetModel(kind)
    return { ...model, paint: batch(model.body, enamel), trim: batch(model.fixed, detail) }
  }
  for (const kind of Object.keys(streetBodies) as StreetKind[]) models.set(kind, build(kind))
  const far = {
    sedan: batch(distantStreetModel('sedan'), enamel),
    suv: batch(distantStreetModel('suv'), enamel),
    bus: batch(distantStreetModel('bus'), enamel),
  }
  const plates = labels(parent, capacity * 6)
  const wheels = batch(streetWheel(), detail, 4)
  const lamps = batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 8)
  const shadow = batch(
    new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: poolTexture(true),
      depthWrite: false,
    }),
  )
  const glow = new THREE.MeshBasicMaterial({
    map: poolTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  const halo = batch(new THREE.PlaneGeometry(), glow, 4)
  const beam = batch(new THREE.PlaneGeometry().rotateX(-Math.PI / 2), glow, 2)
  const world = new THREE.Object3D(),
    part = new THREE.Object3D()
  const tint = new THREE.Color()
  function add(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, color?: number, power = 1) {
    if (color !== undefined) mesh.setColorAt(mesh.count, tint.setHex(color).multiplyScalar(power))
    mesh.setMatrixAt(mesh.count++, matrix)
  }
  function place(
    mesh: THREE.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color?: number,
    power?: number,
    spin = 0,
    turn = 0,
  ) {
    part.position.set(x, y, z)
    part.rotation.set(spin, turn, 0)
    part.scale.set(w, h, d)
    part.updateMatrix()
    add(mesh, part.matrix.premultiply(world.matrix), color, power)
  }
  function draw(circuit: Circuit, v: Pose, sky: Conditions, range: number) {
    const pt = trafficPoint(circuit, v)
    world.position.set(pt.x, pt.height, pt.z)
    world.rotation.set(Math.atan(pt.grade), -Math.atan2(pt.tx, -pt.tz), 0, 'YXZ')
    world.rotateY((v.direction < 0 ? Math.PI : 0) - v.yaw)
    world.updateMatrix()
    const model = models.get(v.kind)
    if (!model) return
    const paint =
      v.kind === 'taxi' ? 0x00a574 : v.kind === 'bus' ? 0x109ba2 : swatches[v.id % swatches.length]
    const { width, length, radius, axles } = streetBodies[v.kind]
    place(shadow, 0, 0.019, 0, width * 1.51, 1, length * 1.33)
    const near = range < (v.kind === 'bus' ? 112 : 84)
    if (!near) {
      add(far[v.kind === 'taxi' ? 'sedan' : v.kind], world.matrix, paint)
      if (v.kind === 'taxi') place(lamps, 0, 1.55, 0.135, 0.654, 0.163, 0.225, 0xffd459)
    } else {
      add(model.paint, world.matrix, paint)
      add(model.trim, world.matrix)
      plates.add(model, world.matrix, v)
      for (const z of axles)
        for (const side of [-1, 1]) {
          const spin = (-v.direction * v.distance) / radius
          place(
            wheels,
            side * (width / 2 - radius * 0.271),
            radius,
            z,
            radius,
            radius,
            radius,
            undefined,
            1,
            spin,
            side < 0 ? Math.PI : 0,
          )
        }
    }
    for (const lamp of model.lamps) {
      const [x, y, z] = lamp.position
      const [w, h, d] = lamp.size
      if (!near && Math.max(w, h) < 0.19) continue
      const red = lamp.rear
      const color = red
        ? v.braking
          ? 0xff3826
          : sky.lights
            ? 0xfc1736
            : 0xa7061e
        : sky.lights
          ? 0xf2faff
          : 0xb4cad4
      place(lamps, x, y, z, w, h, d, color)
      if (Math.max(w, h) < 0.19 || range > 175 || (!sky.lights && !(red && v.braking))) continue
      place(
        halo,
        x,
        y,
        z + Math.sign(z) * 0.04,
        red ? 0.99 : 1.55,
        red ? 0.61 : 1.12,
        1,
        color,
        red ? (v.braking ? 0.81 : 0.32) : sky.night ? 0.79 : 0.39,
        0,
        red ? 0 : Math.PI,
      )
      if (!red) place(beam, x * 1.45, 0.026, z - 5.15, 5.37, 1, 13.2, 0xc2d7f5, sky.night ? 0.34 : 0.1)
    }
  }
  function flush() {
    plates.flush()
    for (const mesh of list) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
        if (!attr) continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
  return {
    draw,
    flush,
    reset() {
      for (const mesh of list) mesh.count = 0
    },
  }
}

// Share one set of instances between the split screens, mirrors and replay.
// Keep the complete loaded loop in the simulation; only submit nearby cars.
export function cityTraffic(parent: THREE.Group, circuit: Circuit) {
  let visible: ReturnType<typeof fleet> | undefined
  return (traffic: readonly Pose[], sky: Conditions, focus: readonly Watcher[]) => {
    if (!visible && (!traffic.length || circuit.series !== 'city')) return
    visible ??= fleet(parent, Math.max(traffic.length, Math.ceil(circuit.length / 64)))
    visible.reset()
    const length = circuit.length
    for (const v of traffic) {
      let range = Infinity
      for (const p of focus) {
        if (p.street || v.branch) {
          const route = v.branch ?? circuit
          const eye = p.street ?? circuit.at(p.distance)
          const sample =
            route.samples[Math.floor(wrap(v.distance, route.length) / route.step)] ?? route.samples[0]
          const x = sample.x - sample.tz * v.offset - eye.x
          const z = sample.z + sample.tx * v.offset - eye.z
          range = Math.min(range, Math.sqrt(x * x + z * z))
        } else {
          range = Math.min(
            range,
            Math.abs(wrap(v.distance - p.distance + length / 2, length) - length / 2),
          )
        }
      }
      if (range < 375) visible.draw(circuit, v, sky, range)
    }
    visible.flush()
  }
}
