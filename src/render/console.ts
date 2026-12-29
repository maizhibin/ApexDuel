import * as THREE from 'three'
import { numberText } from '../game/livery.ts'
import type { Car, Race } from '../game/race.ts'
import { compounds } from '../game/setup.ts'
import { type Closed, type Duct, layouts } from './cockpit-layout.ts'
import { box, rod } from './parts.ts'
import { dialAccent, disc, inscription, lcd, marque, plane, screw, type Trim } from './trim.ts'

// Bake each static module into the dashboard's material batches, preserving
// the local axes of the louvers, rotary switches and face lettering.
function install(g: THREE.Group, module: THREE.Group) {
  module.updateMatrix()
  for (const part of [...module.children]) {
    part.applyMatrix4(module.matrix)
    g.add(part)
  }
}

function port(g: THREE.Group, m: Trim, duct: Duct) {
  const hex = duct === 'hex'
  const turbine = duct === 'turbine'
  const hose = duct === 'hose'
  const n = hex ? 6 : 36
  if (hose) {
    for (let i = 0; i < 6; i++)
      disc(g, i % 2 ? m.cloth : m.gunmetal, [0, 0, -0.064 + i * 0.013], 0.058, 0.015, 28)
  }
  disc(g, m.rubber, [0, 0, -0.009], 0.063, 0.039, n)
  disc(g, turbine ? m.alloy : m.rim, [0, 0, 0.009], 0.059, 0.011, n)
  disc(g, m.black, [0, 0, 0.013], 0.055, 0.009, n)
  disc(g, hex ? m.trim : m.gunmetal, [0, 0, 0.016], 0.05, 0.006, n)
  disc(g, m.deep, [0, 0, 0.019], 0.048, 0.004, n)
  if (hose) {
    // Bell mouth with a finger guard on the single driver cooling hose.
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * i) / 3
      box(g, m.rim, [0, 0, 0.026], [0.096, 0.003, 0.003]).rotation.z = a
    }
    disc(g, m.gunmetal, [0, 0, 0.029], 0.019, 0.014)
    disc(g, m.black, [0, 0, 0.037], 0.015, 0.006)
    disc(g, m.trim, [0, 0, 0.041], 0.007, 0.003)
    return
  }
  if (turbine) {
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5
      const slat = box(g, m.rim, [0.03 * Math.sin(a), 0.03 * Math.cos(a), 0.023], [0.0035, 0.037, 0.011])
      slat.rotation.set(0, 0.45, -a + 0.22, 'ZYX')
    }
    disc(g, m.rim, [0, 0, 0.027], 0.017, 0.012)
    disc(g, m.rubber, [0, 0, 0.034], 0.014, 0.005)
    box(g, m.alloy, [0, 0, 0.038], [0.019, 0.002, 0.002]).rotation.z = 0.34
    return
  }
  for (let i = -3; i <= 3; i++) {
    const y = i * 0.011
    const width = hex ? Math.min(0.076, (0.045 - Math.abs(y)) * 3.46) : 2 * Math.sqrt(0.046 ** 2 - y * y)
    box(g, m.gunmetal, [0, y, 0.024], [width, 0.004, 0.012]).rotation.x = 0.3
  }
  if (hex) {
    for (const s of [-1, 1]) rod(g, m.rim, [0, 0, 0.029], [0.035 * s, 0.019, 0.029], 0.0021)
    rod(g, m.rim, [0, 0, 0.029], [0, -0.038, 0.029], 0.0021)
  } else {
    box(g, m.rim, [0, 0, 0.031], [0.036, 0.008, 0.005], 0.002)
    box(g, m.rubber, [0, 0, 0.034], [0.031, 0.005, 0.003])
  }
}

function grille(g: THREE.Group, m: Trim, duct: Duct) {
  const tall = duct === 'vertical'
  const thin = duct === 'slit'
  const w = tall ? 0.081 : thin ? 0.239 : 0.173
  const h = tall ? 0.139 : thin ? 0.049 : 0.084
  box(g, m.rubber, [0, 0, -0.011], [w + 0.014, h + 0.014, 0.045], 0.011)
  box(g, thin ? m.rim : m.gunmetal, [0, 0, 0.009], [w, h, 0.015], 0.006)
  box(g, m.deep, [0, 0, 0.015], [w - 0.009, h - 0.009, 0.012], 0.005)
  const rows = tall ? 9 : thin ? 3 : 6
  for (let i = 0; i < rows; i++) {
    const y = ((i - (rows - 1) / 2) * (h - 0.012)) / rows
    box(g, m.gunmetal, [0, y, 0.023], [w - 0.014, 0.004, 0.014]).rotation.x = 0.31
  }
  for (const s of [-1, 1])
    box(g, m.rubber, [s * (tall ? 0.015 : w * 0.21), 0, 0.026], [0.004, h - 0.008, 0.008])
  box(g, m.alloy, [0, 0, 0.031], [0.039, 0.007, 0.005], 0.002)
  box(g, m.black, [0, 0, 0.034], [0.034, 0.004, 0.003])
}

// x, y and relative size of the outlets viewed from the offset seat.
const outlets: Record<Closed, [number, number, number][]> = {
  m4: [
    [-0.364, -0.278, 1],
    [0.633, -0.278, 0.94],
  ],
  amg: [
    [-0.348, -0.286, 1.06],
    [0.298, -0.286, 0.96],
    [0.431, -0.286, 0.96],
    [0.564, -0.286, 0.96],
  ],
  huracan: [
    [-0.359, -0.285, 1.03],
    [0.337, -0.285, 1],
    [0.495, -0.285, 1],
  ],
  gt3r: [
    [-0.34, -0.28, 1.04],
    [0.613, -0.275, 0.95],
  ],
  f296: [
    [-0.371, -0.291, 1.01],
    [0.61, -0.29, 1.03],
  ],
  m720: [
    [-0.359, -0.306, 1.11],
    [0.5, -0.301, 1],
  ],
  r8: [
    [-0.362, -0.268, 0.8],
    [0.579, -0.268, 1.15],
  ],
  gtr: [
    [-0.333, -0.292, 0.94],
    [0.602, -0.291, 0.94],
  ],
  c8: [
    [-0.35, -0.264, 0.75],
    [0.546, -0.269, 1.04],
  ],
  vantage: [
    [-0.347, -0.283, 1],
    [0.343, -0.286, 0.95],
    [0.479, -0.286, 0.95],
  ],
  mustang: [
    [-0.336, -0.271, 0.89],
    [0.307, -0.27, 0.82],
    [0.424, -0.27, 0.82],
    [0.541, -0.27, 0.82],
  ],
  rcf: [
    [-0.329, -0.291, 0.97],
    [0.547, -0.288, 0.97],
  ],
  lyra: [
    [-0.352, -0.28, 1],
    [0.312, -0.279, 1],
    [0.476, -0.279, 1],
  ],
  vela: [
    [-0.367, -0.271, 0.82],
    [0.419, -0.211, 0.91],
  ],
  orion: [[-0.312, -0.256, 0.89]],
  nova: [
    [-0.315, -0.26, 0.89],
    [0.315, -0.26, 0.89],
  ],
}

function vents(g: THREE.Group, m: Trim, model: Closed) {
  const { duct } = layouts[model]
  for (const [x, y, scale] of outlets[model]) {
    const vent = new THREE.Group()
    vent.position.set(x, y, duct === 'hose' ? -0.639 : -0.696)
    vent.rotation.set(-0.21, -x * 0.58, 0, 'YXZ')
    vent.scale.set(scale * (duct === 'hex' ? 1.27 : 1), scale, 1)
    if (duct === 'slot' || duct === 'slit' || duct === 'vertical') grille(vent, m, duct)
    else port(vent, m, duct)
    install(g, vent)
  }
}

// A compact second display uses simulated disc heat and the actual garage
// settings. Heat is relative, not a measured temperature in degrees.
function dataPanel(g: THREE.Group, m: Trim, model: Closed) {
  const screen = new THREE.Group()
  screen.position.set(model === 'gtr' ? 0.35 : 0.369, model === 'f296' ? -0.278 : -0.253, -0.675)
  screen.rotation.set(-0.25, -0.32, 0, 'YXZ')
  box(screen, m.rubber, [0, 0, -0.017], [0.225, 0.14, 0.046], 0.011)
  box(screen, m.carbon, [0, 0, 0.001], [0.217, 0.132, 0.015], 0.006)
  box(screen, m.deep, [0, 0, 0.007], [0.196, 0.116, 0.008], 0.003)
  for (const s of [-1, 1])
    for (const t of [-1, 1]) screw(screen, m, [s * 0.102, t * 0.055, 0.009], 0.0032)
  const { ctx, glass, refresh } = lcd(384, 216)
  plane(screen, glass, [0, 0, 0.0112], 0.187, 0.105)
  install(g, screen)
  let last = ''
  const accent = model === 'gtr' ? '#ff5057' : dialAccent[model]
  const white = '#e2e7ef'
  return (car: Car, race: Race) => {
    const { abs, tcs, manual, tyre } = car.kit
    const front = Math.round(car.frontHeat / 50)
    const rear = Math.round(car.rearHeat / 50)
    // Green indicates an armed assist, amber an actual intervention.
    const active = [abs && car.abs > 0.1, tcs && car.tc > 0.12]
    const state = [car.raceNumber, abs, tcs, manual, tyre, front, rear, car.lights, ...active].join('/')
    refresh(race.sky, state !== last)
    if (state === last) return
    last = state
    ctx.fillStyle = '#0b141c'
    ctx.fillRect(0, 0, 384, 216)
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, 6, 45)
    ctx.font = 'bold 32px Barlow, Arial'
    ctx.fillText(marque[model], 18, 34, 251)
    ctx.fillStyle = white
    ctx.fillText(`#${numberText(car.raceNumber)}`, 306, 34, 71)
    ctx.fillStyle = '#233343'
    ctx.fillRect(0, 51, 384, 4)
    ctx.font = 'bold 23px Barlow, Arial'
    ctx.fillStyle = '#afc1d3'
    ctx.fillText('BRAKE HEAT', 15, 84)
    ctx.fillStyle = compounds[tyre].color
    ctx.fillText(tyre.toUpperCase(), 280, 84, 94)
    for (const [i, value] of [front, rear].entries()) {
      ctx.fillStyle = white
      ctx.fillText(i ? 'R' : 'F', 15, 115 + i * 28)
      for (let j = 0; j < 20; j++) {
        ctx.fillStyle = j >= value ? '#2b3944' : j < 11 ? accent : j < 16 ? '#ffcb26' : '#ff442a'
        ctx.fillRect(46 + j * 16.5, 98 + i * 28, 13, 17)
      }
    }
    for (const [i, name] of ['ABS', 'TC', manual ? 'MT' : 'AT', 'LIGHT'].entries()) {
      const on = [abs, tcs, true, car.lights][i]
      ctx.fillStyle = active[i] ? '#ffb61e' : on ? '#1e4136' : '#202933'
      ctx.fillRect(9 + 93 * i, 163, 86, 43)
      ctx.fillStyle = active[i] ? '#17100b' : on ? '#7bfec1' : '#8191a4'
      ctx.textAlign = 'center'
      ctx.fillText(name, 52 + 93 * i, 193, 81)
      ctx.textAlign = 'left'
    }
  }
}

function toggle(g: THREE.Group, m: Trim, x: number, y: number, up: boolean) {
  disc(g, m.rubber, [x, y, 0.007], 0.016, 0.008)
  disc(g, m.alloy, [x, y, 0.013], 0.012, 0.005, 6)
  disc(g, m.deep, [x, y, 0.016], 0.009, 0.003)
  const d = up ? 0.009 : -0.009
  rod(g, m.rim, [x, y, 0.016], [x, y + d, 0.035], 0.004, 0.0035)
  rod(g, m.alloy, [x, y + d * 0.86, 0.033], [x, y + d * 1.45, 0.045], 0.0052, 0.006)
  rod(g, m.gunmetal, [x, y + d * 1.45, 0.045], [x, y + d * 1.53, 0.047], 0.0045)
}

function starter(g: THREE.Group, m: Trim, x: number, y: number) {
  box(g, m.rubber, [x, y, 0.008], [0.048, 0.059, 0.014], 0.006)
  disc(g, m.alloy, [x, y, 0.015], 0.019, 0.007)
  disc(g, m.black, [x, y, 0.02], 0.016, 0.006)
  disc(g, m.buttons.red, [x, y, 0.025], 0.013, 0.006)
  for (const side of [-1, 1]) box(g, m.red, [x + side * 0.021, y, 0.026], [0.006, 0.054, 0.031], 0.003)
  box(g, m.red, [x, y + 0.028, 0.025], [0.047, 0.008, 0.03], 0.003).rotation.x = 0.17
}

function bankMount(model: Closed) {
  const layout = layouts[model]
  switch (layout.panel) {
    case 'pad': {
      // Twelve keys fit a vertical console, the 911's square bank or a low shelf.
      const { columns } = layout
      const [x, top] =
        columns === 3 ? [0.328, -0.172] : columns === 6 ? [0.393, -0.255] : [0.361, -0.195]
      return { columns, rows: 12 / columns, x, top }
    }
    case 'pods':
      return { columns: 2, rows: 3, x: 0.312, top: -0.323 }
    case 'stack':
      return { columns: 2, rows: 5, x: model === 'c8' ? 0.303 : 0.326, top: -0.195 }
    default:
      return {
        columns: 4,
        rows: 2,
        x: 0.39,
        top: layout.panel === 'data' && model !== 'f296' ? -0.333 : -0.358,
      }
  }
}

function bank(g: THREE.Group, m: Trim, model: Closed, side = 1) {
  const { panel } = layouts[model]
  const stack = panel === 'stack'
  const pad = panel === 'pad' || panel === 'pods'
  const { columns, rows, x, top } = bankMount(model)
  const w = 0.056 * columns + 0.025
  const pitch = pad && rows === 4 ? 0.05 : 0.059
  const h = pitch * rows + 0.045
  const module = new THREE.Group()
  module.position.set(x * side, top - h / 2, -0.644)
  module.rotation.set(stack ? -0.32 : -0.215, -side * (stack ? 0.43 : 0.265), stack ? 0.093 : 0, 'YXZ')
  box(module, m.rubber, [0, 0, -0.033], [w + 0.018, h + 0.015, 0.073], 0.012)
  box(module, m.rim, [0, 0, 0], [w + 0.004, h + 0.003, 0.008], 0.004)
  box(module, m.carbon, [0, 0, 0.003], [w, h, 0.008], 0.004)
  const left = (1 - columns) * 0.028
  const first = ((rows - 1) * pitch) / 2 - 0.009
  for (const s of [-1, 1])
    for (const t of [-1, 1]) screw(module, m, [s * (w / 2 - 0.009), t * (h / 2 - 0.009), 0.007], 0.0036)
  const guarded = panel === 'guard' || stack
  const names =
    side < 0
      ? ['PIT', 'RADIO', 'WIP', 'FAN', 'AUX', 'PUMP']
      : stack
        ? ['START', 'MAP', 'PIT', 'RAIN', 'FAN', 'RAD', 'FUEL', 'PUMP', 'WIP', 'AUX']
        : [
            guarded ? 'START' : 'MAIN',
            'IGN',
            'FUEL',
            'FAN',
            'LIGHT',
            'RAIN',
            'MAP',
            'WIP',
            'RAD',
            'PUMP',
            'DRINK',
            'AUX',
          ]
  const { red, green, yellow, blue } = m.buttons
  const colors = [red, yellow, blue, green, m.white, blue, m.trim, green]
  for (let i = 0; i < rows * columns; i++) {
    const bx = left + (i % columns) * 0.056
    const by = first - Math.floor(i / columns) * pitch
    const color = colors[(i + (side < 0 ? 3 : 0)) % colors.length]
    if (i === 0 && guarded) starter(module, m, bx, by)
    else if (panel === 'toggles' || (panel === 'guard' && i > 0 && i < 4))
      toggle(module, m, bx, by, i < 3)
    else if (pad) {
      box(module, m.black, [bx, by, 0.013], [0.046, 0.044, 0.012], 0.004)
      box(module, color, [bx, by, 0.018], [0.04, 0.038, 0.005], 0.002)
      box(module, m.rubber, [bx, by, 0.022], [0.036, 0.034, 0.006], 0.003)
    } else {
      disc(module, m.rim, [bx, by, 0.011], 0.018, 0.007)
      disc(module, m.black, [bx, by, 0.016], 0.016, 0.006)
      disc(module, color, [bx, by, 0.021], 0.012, 0.006)
      if (stack) disc(module, m.black, [bx, by, 0.025], 0.009, 0.004)
    }
  }
  inscription(module, [0, 0, pad ? 0.026 : 0.008], w, h, (ctx) => {
    ctx.scale(768 / (w * 1000), 192 / (h * 1000))
    ctx.fillStyle = '#e8f0f7'
    ctx.textAlign = 'center'
    ctx.font = pad ? 'bold 10px Arial' : 'bold 9px Arial'
    for (let i = 0; i < rows * columns; i++) {
      const bx = (left + w / 2) * 1000 + (i % columns) * 56
      const by = (h / 2 - first + Math.floor(i / columns) * pitch) * 1000
      ctx.fillText(names[i], bx, by + (pad ? 4 : guarded && !i ? -39 : -22), pad ? 32 : 44)
    }
  })
  install(g, module)
}

// Race identification on cars without a model readout. On the others the
// driver-side recess houses the guarded emergency pull and its retaining pin.
function driverPanel(g: THREE.Group, m: Trim, model: Closed) {
  const { meter, panel, cowl, duct } = layouts[model]
  if (cowl === 'tub') return
  const [x, y] = outlets[model][0]
  const module = new THREE.Group()
  module.position.set(x, y - (duct === 'vertical' ? 0.124 : 0.106), -0.687)
  module.rotation.set(-0.25, 0.235, 0, 'YXZ')
  const plaque =
    panel !== 'data' && (meter === 'band' || meter === 'wedge' || meter === 'twin' || meter === 'race')
  if (plaque) {
    box(module, m.rim, [0, 0, -0.005], [0.168, 0.043, 0.013], 0.004)
    box(module, m.rubber, [0, 0, 0], [0.165, 0.04, 0.006], 0.003)
    for (const s of [-1, 1]) screw(module, m, [s * 0.075, 0, 0.003], 0.0035)
    inscription(module, [0, 0, 0.0032], 0.132, 0.032, (ctx) => {
      ctx.fillStyle = dialAccent[model]
      ctx.fillRect(0, 13, 186, 164)
      ctx.fillStyle = '#0b0e14'
      ctx.textAlign = 'center'
      ctx.font = 'italic 900 137px Barlow, Arial'
      ctx.fillText(numberText(m.livery.raceNumber), 90, 146, 161)
      ctx.fillStyle = '#dde1e5'
      ctx.font = 'italic 900 96px Barlow, Arial'
      ctx.fillText(marque[model], 494, 129, 526)
    })
  } else {
    box(module, m.gunmetal, [0, 0, -0.014], [0.125, 0.057, 0.037], 0.006)
    disc(module, m.rubber, [-0.03, 0, 0.005], 0.024, 0.008)
    disc(module, m.rim, [-0.03, 0, 0.011], 0.014, 0.009, 6)
    disc(module, m.alloy, [-0.03, 0, 0.022], 0.006, 0.022)
    rod(module, m.red, [-0.054, 0, 0.033], [-0.006, 0, 0.033], 0.0085)
    inscription(module, [0.026, 0, 0.0047], 0.056, 0.024, (ctx) => {
      ctx.fillStyle = '#b11c16'
      ctx.fillRect(0, 0, 768, 192)
      ctx.textAlign = 'center'
      ctx.font = '900 147px Barlow, Arial'
      ctx.fillStyle = '#f6f6ef'
      ctx.fillText('FIRE', 384, 151, 685)
    })
  }
  install(g, module)
}

export function consolePanel(g: THREE.Group, m: Trim, model: Closed) {
  const { panel } = layouts[model]
  vents(g, m, model)
  driverPanel(g, m, model)
  bank(g, m, model)
  if (panel === 'pods') bank(g, m, model, -1)
  if (panel === 'data') return dataPanel(g, m, model)
}
