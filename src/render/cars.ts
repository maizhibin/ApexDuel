import * as THREE from 'three'
import { paintFor, patternFor } from '../game/livery.ts'
import type { Tyre } from '../game/setup.ts'
import type { Model } from '../game/vehicles.ts'
import { makeFormula } from './chassis.ts'
import { paintTexture } from './graphics.ts'
import { makeClosedCar } from './gt.ts'
import { attach } from './parts.ts'

export function carModel(
  id: number,
  model: Model,
  tyre: Tyre,
  paintIndex?: number,
  patternIndex?: number,
) {
  const paint = paintFor(id, paintIndex)
  const pattern = patternFor(id, patternIndex)
  const car =
    model === 'formula'
      ? makeFormula(id, tyre, paint, pattern)
      : makeClosedCar(id, model, tyre, paint, pattern)
  const heads = new THREE.Group()
  heads.name = 'headlamps'
  const map = paintTexture(128, 128, (ctx) => {
    const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    light.addColorStop(0, '#ffffff')
    light.addColorStop(0.12, '#e7f6fffd')
    light.addColorStop(0.22, '#bde1ff93')
    light.addColorStop(0.53, '#a1caff2f')
    light.addColorStop(1, '#96c9ff00')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 128, 128)
  })
  const glow = new THREE.SpriteMaterial({
    map,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    color: model === 'm4' || model === 'lyra' || model === 'orion' ? 0xffefd2 : 0xe4f6ff,
  })
  glow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <fog_vertex>',
      `
        vec3 ray=normalize(cameraPosition-modelMatrix[3].xyz);
        if(dot(ray,-modelMatrix[2].xyz)<0.)gl_Position=vec4(2.,2.,2.,1.);
        #include <fog_vertex>`,
    )
  }
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffffff })
  for (const source of car.sources) {
    const lens = attach(heads, new THREE.CircleGeometry(0.041, 16), bulb, source)
    lens.rotation.y = Math.PI
    lens.scale.set(1.38, 0.74, 1)
    for (const [w, h] of [
      [1.24, 0.86],
      [2.77, 0.123],
    ]) {
      const sprite = new THREE.Sprite(glow)
      sprite.position.set(...source)
      sprite.position.z -= 0.014
      sprite.scale.set(w, h, 1)
      heads.add(sprite)
    }
  }
  car.frame.add(heads)
  heads.visible = false
  return { model, tyre, paint, pattern, ...car, heads }
}
export type Visual = ReturnType<typeof carModel>
