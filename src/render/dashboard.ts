import * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import type { Car, Race } from '../game/race.ts'
import { isPrototype } from '../game/vehicles.ts'
import { type Closed, layouts } from './cockpit-layout.ts'
import { consolePanel } from './console.ts'
import { fascia } from './fascia.ts'
import { paintTexture, seeded, type XYZ } from './graphics.ts'
import { bonnet, type GT, patch, shapes, shell } from './gt-body.ts'
import { box, combine, rod } from './parts.ts'
import { prototypeNose, prototypeSurface } from './prototype-body.ts'
import { disc, plane, screw, type Trim, tube } from './trim.ts'
import { glassWater, wiperArm, wiperMount } from './wet-glass.ts'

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
  disc(group, m.buttons.green, [0.14, -0.045, 0.019], 0.0018, 0.001)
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
  // Reserve space above the crown and its raised stripes. Long hoods
  // (particularly the Lyra) run well under the base of the windscreen.
  return base.deck(0, lip) - sy + 0.023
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
function sideWindows(g: THREE.Group, m: Trim, model: Closed, seat: XYZ, half: number) {
  // Close the footwell against the door sills when the driver looks down.
  const floor = 0.13 - seat[1]
  box(g, m.carbon, [-seat[0], floor - 0.045, 0.1], [2 * half, 0.09, 2.42])
  if (!isPrototype(model))
    box(g, m.rubber, [-seat[0], floor + 0.079, -0.012], [0.266, 0.263, 1.54], 0.044)
  rod(g, m.cloth, [-half - seat[0], 0.228, -0.34], [half - seat[0], 0.228, -0.34], 0.033)
  box(g, m.cloth, [0, 0.315, 0.46], [3.2, 0.11, 2.02], 0.038)
  box(g, m.cloth, [0, -0.42, 1.29], [3.2, 1.5, 0.2], 0.025)
  const end = isPrototype(model) ? 0.66 : 1.22
  box(g, m.cloth, [(end - 0.62) / 2, 0.284, -0.496], [end + 0.62, 0.157, 0.116], 0.025)
  rod(g, m.rubber, [-0.6, 0.208, -0.5], [end, 0.208, -0.5], 0.012)
  rod(g, m.gunmetal, [-0.6, 0.227, -0.465], [end, 0.227, -0.465], 0.019)
  for (const side of [-1, 1]) {
    const x = side * half - seat[0]
    const sill = isPrototype(model) ? -0.166 : side > 0 ? -0.221 : -0.172
    const at = (inset: number, y: number, z: number): XYZ => [x - side * inset, y, z]
    box(g, m.carbon, at(0, sill - 0.55, 0.13), [0.086, 1.1, 2.38], 0.022)
    box(g, m.cloth, at(0.01, sill - 0.035, 0.13), [0.112, 0.072, 2.36], 0.022)
    rod(g, m.paint, at(-0.043, sill, -1.04), at(-0.043, sill, 0.6), 0.014)
    rod(g, m.rubber, at(0.012, sill, -1.04), at(0.012, sill, 0.6), 0.009)
    rod(g, m.gunmetal, at(0.135, 0.217, -0.51), at(0.135, 0.217, 0.36), 0.046)
    rod(g, m.cloth, at(0.14, 0.217, 0.36), at(0.104, sill, 0.37), 0.067, 0.092)
    box(g, m.cloth, at(0.022, 0, 0.84), [0.24, 0.58, 0.94])
    if (!isPrototype(model)) {
      // Tie the crossed door bars into the sill and the B-pillar. The closed
      // prototypes have moulded carbon side bolsters in this space instead.
      tube(
        g,
        m.gunmetal,
        [
          at(0.104, floor, -0.73),
          at(0.104, sill - 0.115, -0.73),
          at(0.094, sill - 0.055, -0.759),
          at(0.062, sill - 0.049, -0.84),
          at(0.018, sill - 0.044, -0.971),
        ],
        0.041,
        12,
        21,
      )
      rod(g, m.gunmetal, at(0.104, floor, 0.39), at(0.104, sill, 0.39), 0.042)
      rod(g, m.gunmetal, at(0.091, sill - 0.48, -0.73), at(0.091, sill - 0.033, 0.39), 0.038)
      rod(g, m.gunmetal, at(0.106, sill - 0.067, -0.755), at(0.106, sill - 0.56, 0.39), 0.034)
      rod(g, m.rubber, at(0.106, sill - 0.147, -0.57), at(0.106, sill - 0.263, -0.3), 0.041)
    }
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
  const cabin = isPrototype(model) ? undefined : shapes[model].cabin
  const rake = cabin ? clamp((cabin[1] - cabin[0] - 0.72) / 0.38, 0, 1) : 0
  const slope = mix(0.049, 0.097, rake)
  const cage = model === 'rcf' ? m.white : model === 'gt3r' ? m.red : m.gunmetal
  const lean = layouts[model].cowl === 'facet' ? 0.04 : 0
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
    const x = (s === -1 ? -0.745 : 1.201) + s * (rake * 0.04 - lean)
    const roof = (s === -1 ? -0.45 : 0.504) + s * (0.021 - 0.043 * rake)
    const a: XYZ = [x, -0.324, -1.12],
      b: XYZ = [roof, 0.21, -0.517]
    const offset = ([px, py, pz]: XYZ, dx: number, dz: number): XYZ => [px + s * dx, py, pz + dz]
    rod(frame, m.rubber, a, b, 0.075, 0.046)
    rod(frame, m.cloth, offset(a, 0.015, 0.011), offset(b, 0.01, 0.011), 0.078, 0.051)
    rod(frame, m.paint, offset(a, 0.085, 0), offset(b, 0.055, 0), 0.026, 0.017)
    const foot = offset(a, -slope * 0.8, 0.08)
    const rail = offset(b, -0.021, 0.067)
    rod(frame, cage, foot, rail, 0.023)
    rod(frame, cage, rail, [rail[0] + 0.012 * s, 0.226, -0.34], 0.023)
    const brace = (p: number): XYZ => [
      mix(foot[0], rail[0], p),
      mix(foot[1], rail[1], p),
      mix(foot[2], rail[2], p),
    ]
    rod(frame, m.cloth, brace(0.34), brace(0.81), 0.027)
    for (const t of [0.35, 0.39, 0.76, 0.79]) rod(frame, m.black, brace(t), brace(t + 0.012), 0.028)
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
      p1 ? -0.094 : -0.041,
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

export function closedCabin(g: THREE.Group, m: Trim, model: Closed, seat: XYZ, texture: THREE.Texture) {
  let crown = -0.24
  if (isPrototype(model)) {
    const nose = new THREE.Group()
    prototypeNose(nose, m, prototypeSurface(model), true)
    combine(nose)
    nose.position.set(-seat[0], -seat[1], -seat[2])
    g.add(nose)
  } else crown = hood(g, m, model, seat)
  const { frame, arm, wipe } = windscreen(g, m, texture, model)
  const half = isPrototype(model) ? 0.665 : 0.954
  sideWindows(g, m, model, seat, half)
  const mirror = monitor(g, m, texture)
  fascia(g, m, model, crown, -seat[0], half)
  const updatePanel = consolePanel(g, m, model)
  combine(g)
  return (
    aspect: number,
    car: Car,
    placement: { x: number; y: number; width: number },
    race: Race,
    motion: number,
  ) => {
    updatePanel?.(car, race)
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
