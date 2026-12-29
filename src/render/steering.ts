import * as THREE from 'three'
import type { Model } from '../game/vehicles.ts'
import { layouts, type Rim } from './cockpit-layout.ts'
import { hands } from './gloves.ts'
import type { XYZ } from './graphics.ts'
import { attach, box, combine, type Material, rod } from './parts.ts'
import { brand, dialAccent, disc, inscription, screw, type Trim, tube } from './trim.ts'

type Vertex = [number, number]

function plate(g: THREE.Group, m: Material, points: Vertex[], z: number, thickness: number) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  shape.closePath()
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.0016,
    bevelSegments: 2,
  })
  const uv = geom.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 5)
  attach(g, geom, m, [0, 0, z])
}

function rotary(
  g: THREE.Group,
  m: Trim,
  x: number,
  y: number,
  r: number,
  color: Material,
  angle: number,
) {
  disc(g, m.rubber, [x, y, 0.016], r * 1.21, 0.007)
  disc(g, m.rim, [x, y, 0.0195], r * 1.09, 0.004)
  disc(g, m.black, [x, y, 0.023], r, 0.009)
  disc(g, color, [x, y, 0.028], r * 0.87, 0.004)
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * i) / 6
    box(
      g,
      m.rubber,
      [x + r * 0.92 * Math.sin(a), y + r * 0.92 * Math.cos(a), 0.024],
      [0.0018, 0.002, 0.008],
    ).rotation.z = -a
  }
  box(g, m.cloth, [x, y, 0.031], [r * 0.64, r * 1.66, 0.006], 0.0018).rotation.z = angle
  box(
    g,
    m.white,
    [x - r * 0.44 * Math.sin(angle), y + r * 0.44 * Math.cos(angle), 0.0341],
    [0.0019, r * 0.57, 0.0008],
  ).rotation.z = angle
}

function badge(g: THREE.Group, m: Trim, model: Model) {
  const y = -0.006
  if (model === 'm4' || model === 'amg') {
    disc(g, m.alloy, [0, y, 0.016], 0.0207, 0.004, 44)
    disc(g, m.black, [0, y, 0.0181], 0.0195, 0.003, 44)
  }
  inscription(g, [0, y, 0.0202], 0.114, 0.044, (ctx) => {
    ctx.translate(384, 96)
    ctx.scale(1.55, 1)
    ctx.fillStyle = '#f7f8fb'
    ctx.textAlign = 'center'
    if (model === 'm4') {
      ctx.beginPath()
      ctx.arc(0, 0, 58, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#0083d9'
      for (const a of [0, Math.PI]) {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.arc(0, 0, 55, a, a + Math.PI / 2)
        ctx.fill()
      }
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 23px Arial'
      for (let i = -1; i <= 1; i++) {
        ctx.save()
        ctx.rotate(i * 0.68)
        ctx.fillText('BMW'[i + 1], 0, -63)
        ctx.restore()
      }
    } else if (model === 'amg') {
      ctx.strokeStyle = '#dddfe3'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.arc(0, 0, 82, 0, Math.PI * 2)
      ctx.stroke()
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3)
        for (const side of [-1, 1]) {
          ctx.fillStyle = side === 1 ? '#fafafa' : '#878c99'
          ctx.beginPath()
          ctx.moveTo(0, 0)
          ctx.lineTo(side * 14, -8)
          ctx.lineTo(0, -84)
          ctx.fill()
        }
      }
    } else if (model === 'huracan') {
      ctx.fillStyle = '#111318'
      ctx.strokeStyle = '#f7c85b'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(-78, -68)
      ctx.quadraticCurveTo(0, -94, 78, -68)
      ctx.quadraticCurveTo(77, 41, 0, 88)
      ctx.quadraticCurveTo(-77, 41, -78, -68)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#f4d381'
      ctx.font = 'bold 17px Arial'
      ctx.fillText('LAMBORGHINI', 0, -35, 132)
      ctx.font = 'italic 900 59px Barlow, sans-serif'
      ctx.fillText('GT3', 0, 25, 103)
    } else if (model === 'gt3r' || model === 'f296' || model === 'gtr') {
      ctx.font = 'italic 900 74px Barlow, sans-serif'
      ctx.fillStyle = model === 'f296' ? '#ffcf31' : '#f3f4fa'
      ctx.fillText(model === 'gt3r' ? '911' : model === 'f296' ? '296' : 'GT', 0, 6)
      ctx.fillStyle = model === 'gt3r' ? '#fff' : '#ff453a'
      ctx.font = 'italic 900 52px Barlow, sans-serif'
      ctx.fillText(model === 'gtr' ? 'R' : model === 'gt3r' ? 'GT3 R' : 'GT3', 0, 56)
    } else {
      ctx.font = 'bold 45px Arial'
      ctx.letterSpacing = '4px'
      ctx.fillText(brand[model], 0, 16, 287)
      ctx.fillStyle = dialAccent[model]
      ctx.fillRect(-85, 31, 170, 6)
    }
  })
}

// Keep all grips coincident at the driver's thumbs. The shoulders, bridge,
// bottom rail and control plate change around those two fixed contact points.
const shoulders: Record<Rim, number> = {
  butterfly: 0.064,
  d: 0.052,
  horn: 0.08,
  bridge: 0.058,
  round: 0.036,
  wing: 0.075,
  display: 0.079,
}
function rimShape(g: THREE.Group, m: Trim, model: Model) {
  const { rim } = layouts[model]
  const h = shoulders[rim]
  const screen = rim === 'display'
  const wing = rim === 'wing'
  const round = rim === 'round'
  const centre = screen ? 0.073 : wing ? 0.048 : rim === 'horn' ? 0.012 : 0.026
  const bottom = round ? 0.061 : rim === 'bridge' ? 0.075 : 0.088
  const half: Vertex[] = [
    [0, centre],
    [screen ? 0.071 : 0.04, centre + (wing ? -0.009 : 0.004)],
    [0.073, h],
    [0.095, h],
    [0.111, h - 0.02],
    [0.105, -0.027],
    [0.077, -bottom + 0.014],
    [wing ? 0.026 : 0.053, -bottom],
    [0, -bottom],
  ]
  const outline: Vertex[] = [
    ...half,
    ...half
      .slice(1, -1)
      .reverse()
      .map(([x, y]): Vertex => [-x, y]),
  ]
  plate(g, m.rubber, outline, -0.023, 0.03)
  plate(g, m.carbon, outline, 0.008, 0.004)
  for (const s of [-1, 1]) {
    // Paddles behind the fingertips, clear of the upper edge of the rim.
    plate(
      g,
      m.gunmetal,
      [
        [0.086, 0.064],
        [0.125, 0.069],
        [0.133, 0.054],
        [0.121, -0.051],
        [0.092, -0.048],
        [0.082, 0.028],
      ].map(([x, y]) => [s * x, y]),
      -0.051,
      0.005,
    )
    for (let i = 0; i < 3; i++) disc(g, m.deep, [0.105 * s, 0.05 - 0.023 * i, -0.044], 0.007, 0.002)
    if (round) {
      rod(g, m.carbon, [0.045 * s, -0.044, 0], [0.067 * s, -0.101, 0], 0.015)
      continue
    }
    const grip: XYZ[] = [
      [0.057 * s, -bottom + 0.012, 0.001],
      [0.093 * s, -0.083, 0.002],
      [0.132 * s, -0.064, 0.003],
      [0.144 * s, -0.025, 0.005],
      [0.145 * s, 0.035, 0.004],
      [0.134 * s, h + 0.004, 0],
      [(wing ? 0.122 : 0.109) * s, h + (wing ? 0.021 : 0.013), 0],
      [0.093 * s, h + 0.003, -0.002],
    ]
    tube(g, m.cloth, grip, 0.0178, 16, 32)
    tube(g, m.leather, grip.slice(0, 4), 0.0181, 14, 14)
    const end = wing ? 0.121 : 0.109
    if (rim === 'horn' || wing || screen)
      rod(
        g,
        m.trim,
        [s * end, h + (wing ? 0.021 : 0.013), 0],
        [s * (end - 0.009), h + (wing ? 0.018 : 0.012), 0],
        0.0185,
      )
    if (rim === 'butterfly') {
      // Knurled thumb rollers tucked into the cut-outs above the button banks.
      rod(g, m.black, [s * 0.042, 0.037, 0.01], [s * 0.063, 0.056, 0.01], 0.01)
      for (let i = 0; i < 6; i++) {
        const x = 0.044 + i * 0.003
        rod(g, m.trim, [s * x, x - 0.006, 0.01], [s * (x + 0.0012), x - 0.0048, 0.01], 0.0104)
      }
    }
  }
  if (round) {
    const ring: XYZ[] = Array.from({ length: 49 }, (_, i) => {
      const a = (i * Math.PI) / 24
      return [0.146 * Math.sin(a), 0.123 * Math.cos(a) - 0.007, 0.002]
    })
    tube(g, m.cloth, ring, 0.017, 16, 72)
    rod(g, model === 'gtr' ? m.red : m.trim, [-0.009, 0.116, 0.002], [0.009, 0.116, 0.002], 0.0175)
  } else if (rim === 'd' || rim === 'bridge') {
    const y = rim === 'd' ? 0.103 : 0.067
    const crown: XYZ[] = [
      [-0.124, h + 0.008, 0],
      [-0.093, y - 0.009, 0],
      [-0.056, y, 0.003],
      [0, y, 0.004],
      [0.056, y, 0.003],
      [0.093, y - 0.009, 0],
      [0.124, h + 0.008, 0],
    ]
    tube(g, m.cloth, crown, 0.016, 16, 38)
    rod(g, model === 'gt3r' ? m.yellow : m.trim, [-0.008, y, 0.004], [0.008, y, 0.004], 0.0166)
    tube(
      g,
      m.leather,
      [
        [-0.107, -0.079, 0.003],
        [-0.074, -0.099, 0.003],
        [0, -0.101, 0.003],
        [0.074, -0.099, 0.003],
        [0.107, -0.079, 0.003],
      ],
      0.015,
      16,
    )
  }
}

function controls(g: THREE.Group, m: Trim, model: Model) {
  const { rim } = layouts[model]
  const h = shoulders[rim]
  const screen = rim === 'display'
  const round = rim === 'round'
  const wing = rim === 'wing'
  const buttons: Vertex[] = screen
    ? [
        [0.09, 0.05],
        [0.092, 0.014],
        [0.087, -0.02],
      ]
    : round
      ? [
          [0.085, 0.012],
          [0.054, 0.009],
          [0.082, -0.019],
        ]
      : rim === 'horn' || wing
        ? [
            [0.08, h - 0.022],
            [0.089, 0.021],
            [0.059, 0.021],
            [0.076, -0.011],
          ]
        : [
            [0.082, h - 0.021],
            [0.085, 0],
            [0.055, -0.003],
          ]
  for (const s of [-1, 1]) {
    const { red, green, yellow, blue } = m.buttons
    const colors = s < 0 ? [red, green, yellow, blue] : [blue, yellow, red, green]
    const legends =
      s < 0
        ? ['PIT', 'RADIO', 'WIPER', model === 'huracan' ? 'TIMER' : 'FCY']
        : ['FLASH', 'N', 'DRINK', 'START']
    for (const [i, [x, y]] of buttons.entries()) {
      const color = colors[i]
      disc(g, m.rim, [s * x, y, 0.0145], 0.011, 0.004)
      disc(g, m.black, [s * x, y, 0.017], 0.0095, 0.005)
      disc(g, color, [s * x, y, 0.0205], 0.0075, 0.006)
      disc(g, model === 'm4' ? m.black : color, [s * x, y, 0.024], 0.0059, 0.0015)
    }
    const x = screen ? 0.056 : round ? 0.05 : wing ? 0.045 : 0.061
    const y = round ? -0.03 : screen || wing ? -0.054 : -0.046
    const r = round ? 0.012 : 0.016
    const ring = wing ? m.rim : s < 0 ? blue : red
    rotary(g, m, s * x, y, r, ring, 0.7 * s)
    for (let i = 0; i <= 10; i++) {
      const a = (i - 5) * 0.46
      box(
        g,
        i === 5 ? m.yellow : m.white,
        [s * x + r * 1.43 * Math.sin(a), y + r * 1.43 * Math.cos(a), 0.014],
        [0.0009, 0.0029, 0.0006],
      ).rotation.z = -a
    }
    if (!screen) screw(g, m, [0.031 * s, 0.012, 0.014])
    screw(g, m, [0.028 * s, -0.041, 0.014])
    inscription(g, [0.069 * s, 0, 0.0195], 0.088, 0.172, (ctx) => {
      // Work in millimetres so the legends follow their physical buttons.
      ctx.scale(768 / 88, 192 / 172)
      ctx.fillStyle = '#eff4f7'
      ctx.textAlign = 'center'
      ctx.font = 'bold 6.5px Arial'
      for (const [i, [bx, by]] of buttons.entries())
        ctx.fillText(legends[i], 44 + s * (bx * 1000 - 69), 86 - by * 1000 - 12, 26)
      if (!round) ctx.fillText(s < 0 ? 'ABS' : 'TC', 44 + s * (x * 1000 - 69), 86 - y * 1000 + 26, 25)
    })
  }
  if (screen) {
    inscription(g, [0, -0.037, 0.016], 0.061, 0.013, (ctx) => {
      ctx.fillStyle = '#eceff6'
      ctx.font = 'italic 900 131px Barlow, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(brand[model], 384, 139, 721)
    })
  } else badge(g, m, model)
  if (!round)
    rotary(g, m, 0, screen ? -0.066 : -0.056, 0.016, wing ? m.buttons.red : m.buttons.yellow, 0)
}

export function steering(parent: THREE.Group, m: Trim, model: Model) {
  const wheel = new THREE.Group()
  parent.add(wheel)
  const arms = hands(parent, wheel, m)
  const { rim } = layouts[model]
  const moving = rim === 'display'
  rod(wheel, m.rubber, [0, 0, -0.269], [0, 0, -0.02], 0.046, 0.036)
  rod(wheel, m.rim, [0, 0, -0.071], [0, 0, -0.027], 0.04)
  rimShape(wheel, m, model)
  controls(wheel, m, model)
  combine(wheel)
  const y = {
    round: -0.305,
    d: -0.299,
    wing: -0.29,
    bridge: -0.278,
    butterfly: -0.271,
    horn: -0.275,
    display: -0.224,
  }[rim]
  wheel.position.set(0, y, moving ? -0.49 : -0.526)
  wheel.scale.setScalar(moving ? 0.94 : 0.86)
  wheel.rotation.x = moving ? -0.19 : -0.14
  function turn(rack: number) {
    // Smoothly compress the last part of the steering range at parking speed.
    wheel.rotation.z = -1.4 * Math.tanh(rack * 5)
    wheel.updateMatrix()
    for (const pose of arms) pose()
  }
  return { wheel, turn }
}
