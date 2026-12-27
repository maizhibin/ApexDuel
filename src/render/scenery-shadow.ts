import * as THREE from 'three'
import type { Conditions } from '../game/setup.ts'
import { lightDirection } from './daylight.ts'

const staticGroups = new Set(['scenery-port', 'scenery-bridge', 'scenery-rocks', 'city-blocks'])
type ShadowRenderer = Pick<THREE.WebGLRenderer, 'render' | 'getRenderTarget' | 'setRenderTarget'> & {
  capabilities?: Pick<THREE.WebGLCapabilities, 'maxTextureSize'>
}

// Fit a single orthographic texture to the static casters, including changes
// in terrain height. The maximum is shared by both players, even on the Ring.
export function shadowBounds(box: THREE.Box3, direction: THREE.Vector3, avenue = false) {
  const centre = box.getCenter(new THREE.Vector3())
  const range = box.getSize(new THREE.Vector3()).length() / 2 + 2
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2 * range)
  camera.position.copy(centre).addScaledVector(direction, range)
  // Project the long axis of the waterfront onto the wide side of the map.
  if (avenue) camera.up.crossVectors(direction, new THREE.Vector3(-0.1, 0, 1)).normalize()
  camera.lookAt(centre)
  camera.updateMatrixWorld()
  const extent = box.clone().applyMatrix4(camera.matrixWorldInverse).expandByScalar(2)
  camera.left = extent.min.x
  camera.right = extent.max.x
  camera.bottom = extent.min.y
  camera.top = extent.max.y
  camera.updateProjectionMatrix()
  return {
    camera,
    width: Math.min(
      avenue ? 4096 : 1536,
      Math.ceil((avenue ? 12 : 1.65) * (camera.right - camera.left)),
    ),
    height: Math.min(
      avenue ? 1536 : 1024,
      Math.ceil((avenue ? 12 : 1.65) * (camera.top - camera.bottom)),
    ),
  }
}

export function sceneryShadow(avenue = false) {
  const scene = new THREE.Scene()
  const foliage = new Map<THREE.Texture, THREE.MeshDepthMaterial>()
  const structure = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  structure.colorWrite = false
  const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.magFilter = depth.minFilter = THREE.LinearFilter
  const target = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthTexture: depth })
  const projection = new THREE.Matrix4()
  const uniforms = {
    canopyDepth: { value: null as THREE.DepthTexture | null },
    canopyProjection: { value: projection },
    canopyStrength: { value: 0 },
  }
  let last: THREE.Vector3 | undefined
  function bind(root: THREE.Group) {
    // Borrow the original buffers. Their lifetime belongs to the venue.
    scene.clear()
    last = undefined
    for (const depth of foliage.values()) depth.dispose()
    foliage.clear()
    root.updateMatrixWorld()
    function add(obj: THREE.Object3D, building = false) {
      const solid = building || staticGroups.has(obj.name)
      if (
        obj instanceof THREE.Mesh &&
        (avenue ? obj.material.name?.startsWith('beishan-') : solid || obj.material.name === 'canopy')
      ) {
        let material = structure
        if (obj.material.alphaTest > 0 && obj.material.map) {
          const map = obj.material.map
          if (!foliage.has(map)) {
            foliage.set(
              map,
              new THREE.MeshDepthMaterial({
                side: THREE.DoubleSide,
                map,
                alphaTest: avenue ? 0.59 : 0.52,
                colorWrite: false,
              }),
            )
          }
          material = foliage.get(map) ?? structure
        }
        const caster = new THREE.Mesh(obj.geometry, material)
        caster.matrixAutoUpdate = false
        caster.matrix.copy(obj.matrixWorld)
        // Box3 reads the world matrix before the first render. A manually
        // copied local matrix alone leaves reverse-side casters at the origin.
        caster.matrixWorldNeedsUpdate = true
        scene.add(caster)
      }
      for (const child of obj.children) add(child, solid)
    }
    add(root)
    if (avenue && !scene.children.length && uniforms.canopyDepth.value) {
      target.dispose()
      uniforms.canopyDepth.value = null
    }
  }
  function capture(renderer: ShadowRenderer, sky: Conditions, restored: boolean) {
    if (restored) last = undefined
    const direction = lightDirection(sky)
    uniforms.canopyStrength.value = !sky.night && scene.children.length ? (sky.dusk ? 0.47 : 0.36) : 0
    if (!uniforms.canopyStrength.value || last === direction) return
    const { camera, width, height } = shadowBounds(
      new THREE.Box3().setFromObject(scene),
      direction,
      avenue,
    )
    const limit = renderer.capabilities?.maxTextureSize ?? 4096
    target.setSize(Math.min(limit, width), Math.min(limit, height))
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // The close-range map can resolve smaller offsets than the whole course.
    projection.elements[14] -= (avenue ? 0.36 : 1.4) / (camera.far - camera.near)
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(previous)
    uniforms.canopyDepth.value = depth
    last = direction
  }
  return { bind, capture, uniforms }
}
