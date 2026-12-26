import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import { paintTexture, seeded, type XYZ } from './graphics.ts'
import { patch } from './gt-body.ts'
import { attach, body, combine, standard } from './parts.ts'
import { type Trim, tube } from './trim.ts'

function textile(accent: string, cuff: boolean) {
  const map = paintTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#1a1d24'
    ctx.fillRect(0, 0, 512, 512)
    if (cuff) {
      for (const [y, h, c] of [
        [13, 5, '#535967'],
        [27, 8, '#0f1018'],
        [61, 10, '#e1e3e8'],
        [74, 123, accent],
        [199, 7, '#e5e7e5'],
        [210, 22, '#0c0f17'],
        [228, 83, '#242831'],
      ] as const) {
        ctx.fillStyle = c
        ctx.fillRect(0, y, 512, h)
      }
      for (let j = 0; j < 4; j++) {
        ctx.save()
        ctx.translate(j * 128, 0)
        ctx.transform(1, 0, -0.38, 1, 0, 0)
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i === 0 ? '#ebedf5' : i === 1 ? '#151925' : '#06091155'
          ctx.fillRect(18 + i * 13, 74, 9, 123)
        }
        ctx.restore()
      }
    } else {
      const stripe = () => {
        ctx.beginPath()
        ctx.moveTo(184, 519)
        ctx.quadraticCurveTo(197, 383, 127, 286)
        ctx.lineTo(130, 83)
        ctx.lineTo(250, 48)
        ctx.quadraticCurveTo(348, 101, 349, 222)
        ctx.lineTo(291, 361)
        ctx.lineTo(286, 519)
        ctx.closePath()
      }
      stripe()
      ctx.fillStyle = accent
      ctx.fill()
      ctx.strokeStyle = '#0b0d15'
      ctx.lineWidth = 11
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.setLineDash([5, 3])
      ctx.strokeStyle = '#b5bdcc'
      ctx.stroke()
      ctx.setLineDash([])
      ctx.save()
      ctx.clip()
      ctx.transform(1, -0.33, 0.27, 1, -73, 83)
      for (const [y, h, c] of [
        [41, 47, '#2e343d'],
        [93, 12, '#f1f2f5'],
        [113, 99, '#11131b'],
        [221, 11, '#f1f2f5'],
        [242, 9, '#1c202c'],
      ] as const) {
        ctx.fillStyle = c
        ctx.fillRect(0, y, 512, h)
      }
      ctx.fillStyle = '#fff'
      ctx.font = 'italic 900 71px Barlow, sans-serif'
      ctx.fillText('APEX', 163, 188, 143)
      ctx.restore()
      for (let i = 0; i < 4; i++) {
        ctx.beginPath()
        ctx.moveTo(316 + i * 3, 70 + i * 62)
        ctx.lineTo(472, 121 + i * 55)
        ctx.strokeStyle = i === 0 ? '#eceef2' : '#484c53'
        ctx.lineWidth = 6
        ctx.stroke()
      }
    }
    const rand = seeded(662)
    const image = ctx.getImageData(0, 0, 512, 512)
    for (let i = 0; i < image.data.length; i += 4) {
      const v = (rand() + rand() - 1) * 26
      for (let j = 0; j < 3; j++) image.data[i + j] += v
    }
    ctx.putImageData(image, 0, 0)
  })
  return standard('#ffffff', { map, roughness: 0.79, envMapIntensity: 0.27 })
}

type Ring = [height: number, centerX: number, centerZ: number, width: number, depth: number]
const rings: Ring[] = [
  [-0.067, 0.177, 0.074, 0.028, 0.022],
  [-0.052, 0.171, 0.058, 0.035, 0.032],
  [-0.033, 0.165, 0.046, 0.037, 0.036],
  [-0.012, 0.16, 0.034, 0.039, 0.038],
  [0.012, 0.156, 0.027, 0.038, 0.037],
  [0.034, 0.156, 0.023, 0.036, 0.033],
  [0.052, 0.156, 0.014, 0.032, 0.023],
  [0.061, 0.156, 0.011, 0.027, 0.014],
  [0.064, 0.156, 0.011, 0.012, 0.006],
]
function palm(g: THREE.Group, m: Trim, s: number, outer: THREE.Material) {
  const point = (u: number, v: number, raise = 0): XYZ => {
    const theta = (u - 0.5) * Math.PI * 2
    const t = v * (rings.length - 1)
    const i = Math.min(Math.floor(t), rings.length - 2)
    const a = rings[i],
      b = rings[i + 1]
    const y = mix(a[0], b[0], t - i)
    const fold = 0.0013 * Math.sin(y * 283) * Math.max(0, Math.sin(theta))
    const x = mix(a[1], b[1], t - i) + (mix(a[3], b[3], t - i) + raise + fold) * Math.sin(theta)
    const z = mix(a[2], b[2], t - i) + (mix(a[4], b[4], t - i) + raise + fold) * Math.cos(theta)
    return [s * x, y, z]
  }
  const mesh = patch(g, outer, 30, 27, point, s > 0)
  // Keep the printed logo legible on both the left and right glove.
  if (s < 0) {
    const uv = mesh.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.05 - i * 0.022
    tube(
      g,
      m.cloth,
      [
        [0.132 * s, y, -0.016],
        [0.151 * s, y, -0.024],
        [0.173 * s, y, -0.014],
        [0.181 * s, y - 0.003, 0.005],
        [0.178 * s, y - 0.009, 0.024],
      ],
      0.0114 - i * 0.00032,
      10,
      14,
    )
    tube(
      g,
      m.leather,
      [
        [0.176 * s, y - 0.005, -0.013],
        [0.183 * s, y - 0.004, 0.004],
        [0.181 * s, y - 0.013, 0.027],
      ],
      0.0014,
      7,
      7,
    )
  }
  const a: XYZ[] = [
    [0.144 * s, -0.024, 0.047],
    [0.128 * s, -0.002, 0.043],
    [0.117 * s, 0.021, 0.022],
    [0.12 * s, 0.034, 0.002],
  ]
  tube(g, m.palm, a, 0.0167, 12, 18)
  const thumb = attach(g, new THREE.SphereGeometry(1, 18, 14), m.cloth, [s * 0.134, 0.004, 0.044])
  thumb.scale.set(0.018, 0.04, 0.018)
  thumb.rotation.set(-0.5, 0, 0.5 * s)
  tube(
    g,
    m.raceSuit,
    [
      [0.117 * s, 0.037, 0.024],
      [0.119 * s, 0.028, 0.037],
      [0.13 * s, 0.003, 0.064],
      [0.144 * s, -0.012, 0.067],
    ],
    0.0023,
    7,
    10,
  )
  tube(
    g,
    m.leather,
    Array.from({ length: 10 }, (_, i) => point(0.615, i / 10, 0.0009)),
    0.0015,
    6,
    16,
  )
}

export function hands(parent: THREE.Group, wheel: THREE.Group, m: Trim) {
  const color = `#${m.raceSuit.color.getHexString()}`
  const glove = textile(color, false),
    suit = textile(color, true)
  const axis = new THREE.Vector3(0, 0, 1)
  const guide = new THREE.Vector3()
  return [-1, 1].map((s) => {
    palm(wheel, m, s, glove)
    const arm = new THREE.Group()
    parent.add(arm)
    const wrist = new THREE.Vector3(0.17 * s, -0.033, 0.062)
    const elbow = new THREE.Vector3(0.264 * s, -0.454, -0.083)
    body(
      arm,
      suit,
      [
        [-0.01, 0, 0.032, -0.029, 0.029],
        [0.005, 0, 0.039, -0.036, 0.036],
        [0.008, 0, 0.04, -0.037, 0.037],
        [0.026, 0, 0.041, -0.038, 0.038],
        [0.052, 0, 0.044, -0.041, 0.041],
        [0.064, 0, 0.047, -0.043, 0.043],
        [0.067, 0, 0.043, -0.041, 0.041],
        [0.076, 0, 0.049, -0.047, 0.047],
        [0.116, 0, 0.05, -0.05, 0.05],
        [0.128, 0, 0.052, -0.047, 0.05],
        [0.143, 0, 0.049, -0.048, 0.049],
        [0.152, 0, 0.056, -0.054, 0.054],
        [0.21, 0, 0.059, -0.055, 0.055],
        [0.4, 0, 0.065, -0.064, 0.064],
      ],
      0.95,
    )
    combine(arm)
    return () => {
      arm.position.copy(wrist).applyMatrix4(wheel.matrix)
      guide.copy(elbow).sub(arm.position).normalize()
      arm.quaternion.setFromUnitVectors(axis, guide)
    }
  })
}
