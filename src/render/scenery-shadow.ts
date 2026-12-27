import * as THREE from 'three'
import type { Conditions } from '../game/setup.ts'
import { lightDirection } from './daylight.ts'

const staticGroups = new Set(['scenery-port', 'scenery-bridge', 'scenery-rocks', 'city-blocks'])
type ShadowRenderer = Pick<THREE.WebGLRenderer, 'render' | 'getRenderTarget' | 'setRenderTarget'>

// Fit a single orthographic texture to the static casters, including changes
// in terrain height. The maximum is shared by both players, even on the Ring.
export function shadowBounds(box: THREE.Box3, direction: THREE.Vector3) {
  const centre = box.getCenter(new THREE.Vector3())
  const range = box.getSize(new THREE.Vector3()).length() / 2 + 2
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2 * range)
  camera.position.copy(centre).addScaledVector(direction, range)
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
    width: Math.min(1536, Math.ceil(1.65 * (camera.right - camera.left))),
    height: Math.min(1024, Math.ceil(1.65 * (camera.top - camera.bottom))),
  }
}

export function sceneryShadow() {
  const scene = new THREE.Scene()
  const leaves = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.52 })
  const structure = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  leaves.colorWrite = structure.colorWrite = false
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
    leaves.map = null
    root.updateMatrixWorld()
    function add(obj: THREE.Object3D, building = false) {
      const solid = building || staticGroups.has(obj.name)
      if (obj instanceof THREE.Mesh && (solid || obj.material.name === 'canopy')) {
        if (!solid) leaves.map = obj.material.map
        const caster = new THREE.Mesh(obj.geometry, solid ? structure : leaves)
        caster.matrixAutoUpdate = false
        caster.matrix.copy(obj.matrixWorld)
        scene.add(caster)
      }
      for (const child of obj.children) add(child, solid)
    }
    add(root)
  }
  function capture(renderer: ShadowRenderer, sky: Conditions, restored: boolean) {
    if (restored) last = undefined
    const direction = lightDirection(sky)
    uniforms.canopyStrength.value = !sky.night && scene.children.length ? (sky.dusk ? 0.47 : 0.36) : 0
    if (!uniforms.canopyStrength.value || last === direction) return
    const { camera, width, height } = shadowBounds(new THREE.Box3().setFromObject(scene), direction)
    target.setSize(width, height)
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // Only occluders at least 70 cm in front of the road should cast shade.
    projection.elements[14] -= 1.4 / (camera.far - camera.near)
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(previous)
    uniforms.canopyDepth.value = depth
    last = direction
  }
  return { bind, capture, uniforms }
}
