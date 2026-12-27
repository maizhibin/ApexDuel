import * as THREE from 'three'
import type { Model } from '../game/vehicles.ts'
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
    } else {
      ctx.font = model === 'formula' ? 'italic 900 66px Barlow, sans-serif' : 'bold 44px Arial'
      ctx.letterSpacing = '4px'
      ctx.fillText(brand[model], 0, 16, 287)
      ctx.fillStyle = dialAccent[model]
      ctx.fillRect(-85, 31, 170, 6)
    }
  })
}

function controls(g: THREE.Group, m: Trim, model: Model) {
  const h = ['huracan', 'c8', 'f296', 'nova', 'vela'].includes(model)
    ? 0.073
    : ['amg', 'm720', 'r8', 'orion'].includes(model)
      ? 0.061
      : 0.054
  const half: Vertex[] = [
    [0, 0.021],
    [0.041, 0.025],
    [0.072, h],
    [0.092, h],
    [0.11, h - 0.022],
    [0.103, -0.022],
    [0.067, -0.077],
    [0.043, -0.088],
    [0, -0.088],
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
    const inner = s * 0.061
    plate(
      g,
      m.gunmetal,
      [
        [0.086, 0.075],
        [0.124, 0.08],
        [0.134, 0.054],
        [0.123, -0.051],
        [0.092, -0.048],
        [0.082, 0.028],
      ].map(([x, y]) => [s * x, y]),
      -0.051,
      0.005,
    )
    for (let i = 0; i < 3; i++) disc(g, m.deep, [0.105 * s, 0.056 - 0.023 * i, -0.044], 0.007, 0.002)
    const grip: XYZ[] = [
      [0.062 * s, -0.075, 0.001],
      [0.091 * s, -0.088, 0.002],
      [0.13 * s, -0.063, 0.003],
      [0.144 * s, -0.025, 0.005],
      [0.145 * s, 0.035, 0.004],
      [0.133 * s, 0.073, 0],
      [0.106 * s, h + 0.015, -0.003],
      [0.085 * s, h - 0.009, 0.001],
    ]
    tube(g, m.cloth, grip, 0.0178, 16, 34)
    tube(g, m.leather, grip.slice(0, 4), 0.0182, 16, 14)
    rod(g, m.trim, [s * 0.129, h + 0.017, -0.001], [s * 0.12, h + 0.018, -0.002], 0.019)
    const row = s === -1 ? [m.red, m.green, m.yellow] : [m.blue, m.yellow, m.red]
    const legends = s === -1 ? ['PIT', 'RADIO', 'WIPER'] : ['FLASH', 'N', 'DRINK']
    for (let i = 0; i < 3; i++) {
      const x = s * [0.084, 0.087, 0.059][i],
        y = [h - 0.018, 0.001, -0.004][i]
      disc(g, m.alloy, [x, y, 0.0145], 0.011, 0.004)
      disc(g, m.rubber, [x, y, 0.017], 0.0095, 0.005)
      disc(g, row[i], [x, y, 0.0205], 0.0075, 0.006)
      disc(g, row[i], [x, y, 0.024], 0.0068, 0.0015)
    }
    inscription(g, [0.069 * s, 0.012, 0.016], 0.083, 0.126, (ctx) => {
      ctx.scale(768 / 0.083, 192 / 0.126)
      ctx.fillStyle = '#e5e8ea'
      ctx.textAlign = 'center'
      for (let i = 0; i < 3; i++) {
        ctx.save()
        ctx.translate(
          0.0415 + s * ([0.084, 0.087, 0.059][i] - 0.069),
          0.075 - [h - 0.018, 0.001, -0.004][i],
        )
        ctx.scale(0.00002, 0.00002)
        ctx.font = 'bold 335px Arial'
        ctx.fillText(legends[i], 0, -565, 1240)
        ctx.restore()
      }
      ctx.save()
      ctx.translate(0.0415 - 0.008 * s, 0.034)
      ctx.scale(0.00002, 0.00002)
      ctx.font = 'bold 430px Arial'
      ctx.fillText(s === -1 ? 'ABS' : 'TC', 0, 2320)
      ctx.restore()
    })
    rotary(g, m, inner, -0.047, 0.017, s === -1 ? m.blue : m.red, 0.7 * s)
    for (let i = 0; i <= 10; i++) {
      const a = (i - 5) * 0.46
      box(
        g,
        i === 5 ? m.yellow : m.white,
        [inner + 0.024 * Math.sin(a), -0.047 + 0.024 * Math.cos(a), 0.014],
        [0.00075, 0.0027, 0.0006],
      ).rotation.z = -a
    }
    screw(g, m, [0.031 * s, 0.012, 0.014])
    screw(g, m, [0.035 * s, -0.061, 0.014])
    rod(g, m.black, [0.052 * s, -0.083, -0.005], [0, -0.089, -0.004], 0.011)
  }
  if (['amg', 'gt3r', 'gtr', 'vantage', 'mustang', 'rcf', 'lyra'].includes(model)) {
    // Offset the upper rim toward the driver to leave the fixed dash readable.
    const y = model === 'amg' || model === 'vantage' ? 0.04 : 0.049
    const crown: XYZ[] = [
      [-0.117, h + 0.014, 0],
      [-0.096, y + 0.013, 0.002],
      [-0.061, y + 0.004, 0.004],
      [0, y, 0.006],
      [0.061, y + 0.004, 0.004],
      [0.096, y + 0.013, 0.002],
      [0.117, h + 0.014, 0],
    ]
    tube(g, m.cloth, crown, 0.013, 16, 42)
    rod(g, model === 'gt3r' ? m.yellow : m.trim, [-0.006, y, 0.006], [0.006, y, 0.006], 0.0136)
    for (const s of [-1, 1]) {
      rod(g, m.black, [0.008 * s, y + 0.0002, 0.006], [0.01 * s, y + 0.0002, 0.006], 0.0135)
    }
    tube(
      g,
      m.leather,
      [
        [-0.107, -0.085, 0.003],
        [-0.074, -0.1, 0.003],
        [0, -0.102, 0.003],
        [0.074, -0.1, 0.003],
        [0.107, -0.085, 0.003],
      ],
      0.014,
      16,
    )
  }
  rotary(g, m, 0, -0.057, 0.017, m.yellow, 0)
  badge(g, m, model)
}

export function steering(parent: THREE.Group, m: Trim, model: Model) {
  const wheel = new THREE.Group()
  parent.add(wheel)
  const arms = hands(parent, wheel, m)
  rod(wheel, m.rubber, [0, 0, -0.169], [0, 0, -0.02], 0.046, 0.036)
  rod(wheel, m.rim, [0, 0, -0.071], [0, 0, -0.027], 0.04)
  controls(wheel, m, model)
  combine(wheel)
  // Keep the top glove below the speed and gear digits at high lock.
  wheel.position.set(0, -0.322, -0.508)
  wheel.scale.setScalar(0.84)
  wheel.rotation.x = -0.12
  return (rack: number) => {
    // Smoothly compress the last part of the steering range at parking speed.
    wheel.rotation.z = -1.4 * Math.tanh(rack * 5)
    wheel.updateMatrix()
    for (const pose of arms) pose()
  }
}
