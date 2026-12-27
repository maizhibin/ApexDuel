import * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import type { Car, Race } from '../game/race.ts'
import { isPrototype, type Prototype } from '../game/vehicles.ts'
import { paintTexture, seeded, type XYZ } from './graphics.ts'
import { bonnet, type GT, patch, shell } from './gt-body.ts'
import { box, combine, rod } from './parts.ts'
import { prototypeNose, prototypeSurface } from './prototype-body.ts'
import { disc, inscription, marque, plane, screw, type Trim, tube } from './trim.ts'
import { glassWater, wiperArm, wiperMount } from './wet-glass.ts'

type Closed = GT | Prototype

export function glass(
  g: THREE.Group,
  texture: THREE.Texture,
  p: XYZ,
  w: number,
  h: number,
  left = 0,
  right = 1,
) {
  const mat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
  const mirror = plane(g, mat, p, w, h)
  // A car on the driver's left must stay on the left in a rear-facing camera.
  const uv = mirror.geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - mix(left, right, uv.getX(i)))
}

function monitor(g: THREE.Group, m: Trim, tex: THREE.Texture) {
  const group = new THREE.Group()
  g.add(group)
  rod(group, m.rubber, [0.018, 0.027, -0.02], [0.01, 0.444, 0.006], 0.013)
  box(group, m.rubber, [0, 0, 0], [0.319, 0.101, 0.026], 0.012)
  box(group, m.gunmetal, [0, 0, 0.011], [0.313, 0.096, 0.012], 0.006)
  box(group, m.deep, [0, 0, 0.016], [0.308, 0.09, 0.006], 0.003)
  glass(group, tex, [0, 0, 0.0192], 0.298, 0.0838)
  for (const s of [-1, 1]) screw(group, m, [0.155 * s, 0, 0.018], 0.0021)
  disc(group, m.green, [0.14, -0.045, 0.019], 0.0018, 0.001)
  combine(group)
  return group
}

function hood(g: THREE.Group, m: Trim, model: GT, [sx, sy, sz]: XYZ) {
  const base = shell(model)
  const panel = new THREE.Group()
  const lip = bonnet(panel, { ...m, metal: m.rim }, model, base)
  const point = (x: number, z: number) => base.corner(x, base.deck(x, z), z)
  // Close the raised fenders against the scuttle. The rear edge of a low
  // bonnet can project above the dash, especially under hard braking.
  patch(panel, m.paint, 56, 8, (u, v) => {
    const [x, y, z] = point((2 * u - 1) * base.width(lip), lip)
    return [x, y - 0.154 * v ** 1.7, z + 0.145 * v]
  })
  for (const s of [-1, 1]) {
    patch(
      panel,
      m.paint,
      38,
      3,
      (u, v) => {
        const z = mix(base.z0, lip, u)
        const [x, y, depth] = point(s * base.width(z), z)
        return [x, y - 0.25 * v, depth]
      },
      s < 0,
    )
  }
  combine(panel)
  panel.position.set(-sx, -sy, -sz)
  g.add(panel)
}

// Laminated windscreen, with a sun strip, a printed ceramic edge and the
// faint reflection of the top of the dash. Keep the sightline optically clear.
function laminate(frame: THREE.Group, model: Closed) {
  const map = paintTexture(1024, 512, (ctx) => {
    const tint = ctx.createLinearGradient(0, 0, 0, 512)
    tint.addColorStop(0, '#051a31b3')
    tint.addColorStop(0.075, '#0c284867')
    tint.addColorStop(0.196, '#12416614')
    tint.addColorStop(0.51, '#639ca005')
    tint.addColorStop(0.8, '#73bcc108')
    tint.addColorStop(1, '#d1e0ed28')
    ctx.fillStyle = tint
    ctx.fillRect(0, 0, 1024, 512)
    const print = ctx.createLinearGradient(0, 0, 1024, 0)
    for (const edge of [0, 1]) {
      const sign = edge === 1 ? -1 : 1
      print.addColorStop(edge, '#03070ef7')
      print.addColorStop(edge + sign * 0.039, '#050a12c5')
      print.addColorStop(edge + sign * 0.083, '#09142700')
    }
    ctx.fillStyle = print
    ctx.fillRect(0, 0, 1024, 512)
    ctx.fillStyle = '#05091068'
    for (let j = 0; j < 6; j++) {
      const radius = 1.69 - j * 0.27
      for (let i = 0; i < 256; i++) {
        ctx.beginPath()
        ctx.arc(i * 4 + (j % 2) * 2, 30 + 4 * j, radius, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // The reflected vent slats fade out below the racing line.
    for (const x of [157, 599, 815]) {
      ctx.save()
      ctx.translate(x, 459)
      ctx.rotate((x - 450) * 0.00017)
      for (let j = 0; j < 5; j++) {
        ctx.fillStyle = '#d2dfef18'
        ctx.fillRect(-58, 3 * j, 116, 0.8)
        ctx.fillStyle = '#19233614'
        ctx.fillRect(-58, 3 * j + 0.9, 116, 1.1)
      }
      ctx.restore()
    }
    const rand = seeded(702)
    for (let i = 0; i < 390; i++) {
      const x = rand() * 1024,
        y = rand() * 512
      if (x > 217 && x < 655 && y > 139 && y < 441) continue
      ctx.fillStyle = rand() < 0.7 ? '#fcf8dc2c' : '#16171d22'
      ctx.fillRect(x, y, rand() * 1.3 + 0.3, rand() + 0.33)
    }
  })
  const pane = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  patch(
    frame,
    pane,
    18,
    7,
    (u, v) => [
      isPrototype(model)
        ? (2 * u - 1) * mix(0.943, 0.463, v)
        : mix(mix(-0.747, 1.205, u), mix(-0.457, 0.521, u), v),
      mix(-0.256, 0.304, v),
      mix(-1.159, -0.538, v) -
        4 * u * (1 - u) * (isPrototype(model) ? 0.147 : model === 'huracan' ? 0.115 : 0.068),
    ],
    true,
  )
  return glassWater(pane)
}

// The side windows are viewed from the driver's offset seat. Keep the cage
// and door panels at full depth even when a split screen narrows the dash.
function sideWindows(g: THREE.Group, m: Trim, model: Closed, seat: XYZ) {
  box(g, m.cloth, [0, 0.315, 0.46], [3.2, 0.11, 2.02], 0.038)
  box(g, m.cloth, [0, -0.42, 1.29], [3.2, 1.5, 0.2], 0.025)
  const end = isPrototype(model) ? 0.66 : 1.22
  box(g, m.cloth, [(end - 0.62) / 2, 0.284, -0.496], [end + 0.62, 0.157, 0.116], 0.025)
  rod(g, m.rubber, [-0.6, 0.208, -0.5], [end, 0.208, -0.5], 0.012)
  rod(g, m.gunmetal, [-0.6, 0.227, -0.465], [end, 0.227, -0.465], 0.019)
  for (const side of [-1, 1]) {
    const x = side * (isPrototype(model) ? 0.665 : 0.954) - seat[0]
    const sill = isPrototype(model) ? -0.144 : side > 0 ? -0.221 : -0.172
    const at = (inset: number, y: number, z: number): XYZ => [x - side * inset, y, z]
    box(g, m.carbon, at(0, sill - 0.55, 0.13), [0.086, 1.1, 2.38], 0.022)
    box(g, m.cloth, at(0.01, sill - 0.035, 0.13), [0.112, 0.072, 2.36], 0.022)
    rod(g, m.paint, at(-0.043, sill, -1.04), at(-0.043, sill, 0.6), 0.014)
    rod(g, m.rubber, at(0.012, sill, -1.04), at(0.012, sill, 0.6), 0.009)
    rod(g, m.gunmetal, at(0.135, 0.217, -0.51), at(0.135, 0.217, 0.36), 0.046)
    rod(g, m.cloth, at(0.14, 0.217, 0.36), at(0.104, sill, 0.37), 0.067, 0.092)
    box(g, m.cloth, at(0.022, 0, 0.84), [0.24, 0.58, 0.94])
    rod(g, m.gunmetal, at(0.091, sill - 0.48, -0.76), at(0.091, sill - 0.033, 0.42), 0.038)
    rod(g, m.gunmetal, at(0.106, sill - 0.045, -0.79), at(0.106, sill - 0.56, 0.4), 0.034)
    rod(g, m.rubber, at(0.106, sill - 0.14, -0.57), at(0.106, sill - 0.257, -0.3), 0.041)
    // Recessed door pull and fabric release strap.
    box(g, m.rubber, at(0.043, sill - 0.103, -0.2), [0.021, 0.094, 0.224], 0.01)
    for (const z of [-0.288, -0.112])
      rod(g, m.alloy, at(0.053, sill - 0.103, z), at(0.057, sill - 0.103, z), 0.006)
    box(g, m.red, at(0.067, sill - 0.101, -0.2), [0.028, 0.029, 0.121], 0.009)
  }
}

function windscreen(g: THREE.Group, m: Trim, tex: THREE.Texture, model: Closed) {
  const frame = new THREE.Group()
  g.add(frame)
  const wipe = laminate(frame, model)
  // The windshield aperture follows the pane width. Only the frame is adapted,
  // so the driver's instruments and the world keep their own perspective.
  const slope = model === 'huracan' ? 0.103 : model === 'amg' ? 0.051 : 0.067
  for (const s of [-1, 1]) {
    if (isPrototype(model)) {
      // The closed prototypes wrap the screen and the welded hoop around
      // the driver; the narrow central Nova has matching pillars on both sides.
      const d = model === 'orion' ? 0.088 : 0
      const arc: XYZ[] = [
        [0.942 * s + d, -0.32, -1.117],
        [0.722 * s + d, -0.103, -0.926],
        [0.507 * s + d * 0.47, 0.143, -0.619],
        [0.354 * s, 0.227, -0.529],
        [0, 0.241, -0.526],
      ]
      tube(frame, m.carbon, arc, 0.052, 10, 24)
      tube(
        frame,
        m.paint,
        arc.map(([x, y, z]) => [x + 0.044 * s, y, z + 0.013]),
        0.023,
        8,
        20,
      )
      tube(
        frame,
        m.trim,
        arc.map(([x, y, z]) => [x - 0.038 * s, y, z + 0.043]),
        0.005,
        6,
        20,
      )
      continue
    }
    const x = s === -1 ? -0.745 : 1.201
    const roof = s === -1 ? -0.45 : 0.504
    const a: XYZ = [x, -0.324, -1.12],
      b: XYZ = [roof, 0.21, -0.517]
    const offset = ([px, py, pz]: XYZ, dx: number, dz: number): XYZ => [px + s * dx, py, pz + dz]
    rod(frame, m.rubber, a, b, 0.075, 0.046)
    rod(frame, m.cloth, offset(a, 0.015, 0.011), offset(b, 0.01, 0.011), 0.078, 0.051)
    rod(frame, m.paint, offset(a, 0.085, 0), offset(b, 0.055, 0), 0.026, 0.017)
    rod(frame, m.rim, offset(a, -slope * 0.81, 0.064), offset(b, -0.021, 0.049), 0.017)
    rod(frame, m.gunmetal, offset(a, -slope * 0.8, 0.067), offset(b, -0.021, 0.052), 0.016)
    rod(frame, m.cloth, offset(a, -slope * 0.8, 0.067), offset(b, -0.021, 0.052), 0.019)
    for (const t of [0.26, 0.32, 0.81]) {
      const at = (p: number): XYZ =>
        offset(
          [mix(a[0], b[0], p), mix(a[1], b[1], p), mix(a[2], b[2], p)],
          -mix(slope * 0.8, 0.021, p),
          mix(0.067, 0.052, p),
        )
      rod(frame, m.black, at(t), at(t + 0.012), 0.0207)
    }
  }
  const mount = new THREE.Group()
  mount.position.set(...wiperMount.pivot)
  mount.rotation.x = wiperMount.rake
  const arm = wiperArm()
  mount.add(arm)
  frame.add(mount)
  for (const s of [-1, 1]) {
    const side = new THREE.Group()
    frame.add(side)
    const p1 = isPrototype(model)
    side.position.set(
      s * (p1 ? 0.628 : s > 0 ? 1.415 : 0.904) + (model === 'orion' ? 0.081 : 0),
      p1 ? -0.15 : -0.041,
      -1.029,
    )
    side.scale.setScalar(p1 ? 0.858 : 0.88)
    side.rotation.y = -s * 0.41
    rod(side, m.black, [-s * 0.096, -0.027, -0.02], [-s * 0.173, -0.25, 0.04], 0.009)
    rod(side, m.carbon, [-s * 0.015, -0.022, -0.01], [-s * 0.173, -0.25, 0.04], 0.014, 0.024)
    box(side, p1 ? m.carbon : m.paint, [0, 0, -0.015], [0.204, 0.102, 0.056], 0.023)
    if (p1) box(side, m.trim, [0, 0.046, 0.014], [0.149, 0.003, 0.007])
    box(side, m.black, [0, 0, 0.009], [0.198, 0.093, 0.017], 0.008)
    glass(side, tex, [0, 0, 0.018], 0.182, 0.078, s < 0 ? 0 : 0.46, s < 0 ? 0.54 : 1)
    combine(side)
  }
  combine(frame)
  return { frame, arm, wipe }
}

function vents(g: THREE.Group, m: Trim, model: Closed) {
  const positions = isPrototype(model)
    ? [-0.39, 0.39]
    : model === 'amg'
      ? [-0.4, 0.32, 0.45, 0.58]
      : [-0.407, 0.352, 0.563]
  const round = model === 'amg' || model === 'gt3r' || model === 'lyra' || model === 'orion'
  for (const x of positions) {
    const vent = new THREE.Group()
    g.add(vent)
    vent.position.set(x, round ? -0.283 : -0.278, -0.702)
    vent.rotation.set(-0.17, x > 0 ? -0.12 : 0.19, 0)
    const w = round ? 0.115 : 0.19
    const height = round ? 0.115 : 0.084
    const r = round ? 0.0575 : model === 'huracan' ? 0.029 : 0.009
    if (round) {
      disc(vent, m.deep, [0, 0, 0], r + 0.005, 0.042, 48)
      disc(vent, m.rim, [0, 0, 0.017], r, 0.025, 48)
      disc(vent, m.gunmetal, [0, 0, 0.03], r - 0.003, 0.007, 48)
      disc(vent, m.rubber, [0, 0, 0.033], r - 0.008, 0.006, 48)
      disc(vent, m.deep, [0, 0, 0.035], r - 0.012, 0.007, 48)
    } else {
      box(vent, m.deep, [0, 0, 0], [w + 0.014, height + 0.014, 0.035], 0.013)
      box(vent, m.rim, [0, 0, 0.018], [w, height, 0.016], r)
      box(vent, m.rubber, [0, 0, 0.022], [w - 0.006, height - 0.006, 0.016], r)
      box(vent, m.deep, [0, 0, 0.025], [w - 0.018, height - 0.017, 0.016], r)
    }
    for (let i = -3; i <= 3; i++) {
      const a = i * height * 0.108
      const width = round ? 2 * Math.sqrt((r - 0.011) ** 2 - a * a) : w - 0.019
      box(vent, m.gunmetal, [0, a, 0.04], [width, 0.003, 0.013]).rotation.x = 0.25
      box(vent, m.rubber, [0, a - 0.002, 0.041], [width, 0.003, 0.01])
    }
    box(vent, m.rim, [0, 0, 0.048], [0.042, 0.007, 0.006], 0.002)
    box(vent, m.rubber, [0, 0, 0.051], [0.039, 0.004, 0.005])
    combine(vent)
  }
}

function switches(g: THREE.Group, m: Trim, model: Closed) {
  const console = new THREE.Group()
  g.add(console)
  console.rotation.set(-0.21, -0.18, 0)
  console.position.set(0.376, -0.506, -0.668)
  box(console, m.rubber, [0, 0, -0.023], [0.263, 0.301, 0.044], 0.016)
  box(console, m.carbon, [0, 0, 0], [0.25, 0.289, 0.008], 0.003)
  for (const s of [-1, 1]) for (const v of [-1, 1]) screw(console, m, [s * 0.115, 0.133 * v, 0.005])
  for (let i = 0; i < 12; i++) {
    const x = ((i % 4) - 1.5) * 0.056,
      y = 0.086 - 0.061 * Math.floor(i / 4)
    const color = [m.red, m.white, m.yellow, m.blue, m.green, m.white, m.green, m.white][i % 8]
    disc(console, m.rim, [x, y, 0.007], 0.017, 0.009)
    disc(console, m.rubber, [x, y, 0.012], 0.015, 0.007)
    disc(console, color, [x, y, 0.018], 0.0105, 0.007)
  }
  inscription(console, [0, 0.024, 0.005], 0.227, 0.21, (ctx) => {
    ctx.fillStyle = '#eee'
    ctx.font = 'bold 11px Arial'
    ctx.scale(3, 1)
    ctx.textAlign = 'center'
    const tags = [
      'MAIN',
      'IGN',
      'FUEL',
      'FAN',
      'LIGHT',
      'AUX',
      'RAD',
      'WIP',
      'MAP',
      'RAIN',
      'PUMP',
      'AC',
    ]
    for (const [i, t] of tags.entries()) ctx.fillText(t, 34 + (i % 4) * 63, 18 + Math.floor(i / 4) * 56)
  })
  combine(console)
  inscription(g, [0.85, -0.291, -0.687], 0.301, 0.066, (ctx) => {
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 141px Barlow, sans-serif'
    ctx.fillStyle = '#d8dde8'
    ctx.fillText(marque[model], 384, 134, 711)
  })
}
export function closedCabin(g: THREE.Group, m: Trim, model: Closed, seat: XYZ, texture: THREE.Texture) {
  if (isPrototype(model)) {
    const nose = new THREE.Group()
    prototypeNose(nose, m, prototypeSurface(model), true)
    combine(nose)
    nose.position.set(-seat[0], -seat[1], -seat[2])
    g.add(nose)
  } else hood(g, m, model, seat)
  const { frame, arm, wipe } = windscreen(g, m, texture, model)
  sideWindows(g, m, model, seat)
  const mirror = monitor(g, m, texture)
  // A soft raised binnacle behind the dash cluster and a curved scuttle.
  box(g, m.deep, [0, -0.67, -0.906], [4, 0.881, 0.32], 0.05)
  box(g, m.carbon, [0, -0.479, -0.869], [3.8, 0.496, 0.252], 0.05)
  box(g, m.suede, [0, -0.229, -0.97], [3.8, 0.057, 0.492], 0.027)
  box(g, m.cloth, [0, -0.243, -0.742], [3.69, 0.028, 0.062], 0.009)
  box(g, m.carbon, [0, -0.239, -0.733], [3.68, 0.016, 0.054], 0.004)
  for (const s of [-1, 1]) {
    const y = s < 0 ? -0.343 : -0.351
    tube(
      g,
      m.trim,
      [
        [1.31 * s, y, -0.702],
        [0.56 * s, y, -0.708],
        [0.32 * s, y - 0.001, -0.711],
        [0.27 * s, y - 0.003, -0.735],
      ],
      0.0024,
    )
  }
  const cowl = ([x, h, z]: XYZ): XYZ => [x, -0.207 + h, z]
  const arc: XYZ[] = [
    [-0.303, -0.136, -0.692],
    [-0.239, -0.045, -0.692],
    [-0.202, 0.015, -0.689],
    [-0.147, 0.067, -0.69],
    [0, 0.075, -0.694],
    [0.147, 0.067, -0.69],
    [0.202, 0.015, -0.695],
    [0.239, -0.045, -0.703],
    [0.295, -0.134, -0.71],
  ]
  const profile = new THREE.CatmullRomCurve3(arc.map((p) => new THREE.Vector3(...cowl(p))))
  patch(
    g,
    m.suede,
    36,
    7,
    (u, v) => {
      const p = profile.getPoint(u)
      return [p.x * (1 - v * 0.11), p.y - 0.068 * v ** 2, p.z - 0.421 * v]
    },
    true,
  )
  patch(g, m.deep, 36, 1, (u, v) => {
    const p = profile.getPoint(u)
    return [p.x, p.y - 0.246 * v, p.z - 0.025 * v]
  })
  tube(g, m.cloth, arc.map(cowl), 0.011)
  tube(
    g,
    m.gunmetal,
    arc.map(([x, y, z]) => cowl([x, y - 0.004, z + 0.01])),
    0.0022,
  )
  for (const s of [-1, 1]) {
    for (const a of [0.38, 0.73]) {
      box(g, m.deep, [a * s, -0.199, -0.937], [0.255, 0.006, 0.072], 0.002)
      for (let i = -2; i <= 2; i++)
        box(g, m.gunmetal, [a * s, -0.195, -0.937 + i * 0.012], [0.251, 0.004, 0.005])
    }
  }
  vents(g, m, model)
  switches(g, m, model)
  combine(g)
  return (
    aspect: number,
    car: Car,
    placement: { x: number; y: number; width: number },
    race: Race,
    motion: number,
  ) => {
    const wide = clamp(aspect / 1.73, 0.14, 1.13)
    arm.rotation.z = wipe(race, car, !!motion, wide)
    frame.scale.x = wide
    const scale = (placement.width * 0.405) / (0.86 * 0.319 + placement.width * 0.019)
    const unit = (0.405 - scale * 0.019) / 0.86
    mirror.position.set(placement.x * unit, (0.406 - placement.y) * unit, -0.405)
    mirror.scale.setScalar(scale)
    mirror.rotation.y = -clamp(placement.x * 0.32, -0.15, 0.15)
    return arm.rotation.z
  }
}
