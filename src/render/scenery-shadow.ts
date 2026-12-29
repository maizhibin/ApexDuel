import * as THREE from 'three'
import type { Conditions } from '../game/setup.ts'
import { lightDirection } from './daylight.ts'

const landmarks = new Set([
  '雷峰塔山门',
  '岳王庙',
  '净慈寺',
  '南屏晚钟',
  '钱王祠',
  '郭庄',
  '断桥残雪',
  '云水光中',
  '集贤亭',
  '夕影亭',
  '曲院风荷',
])
const staticGroups = new Set(['scenery-port', 'scenery-bridge', 'scenery-rocks', 'city-blocks'])
export type ShadowRenderer = Pick<
  THREE.WebGLRenderer,
  'render' | 'getRenderTarget' | 'setRenderTarget'
> & {
  capabilities?: Pick<THREE.WebGLCapabilities, 'maxTextureSize'>
}

// Fit a single orthographic texture to the static casters, including changes
// in terrain height. The maximum is shared by both players, even on the Ring.
export function shadowBounds(box: THREE.Box3, direction: THREE.Vector3, avenue = false, city = false) {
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
      avenue ? 4096 : city ? 3072 : 1536,
      Math.ceil((avenue ? 12 : city ? 2.4 : 1.65) * (camera.right - camera.left)),
    ),
    height: Math.min(
      avenue ? 1536 : city ? 2048 : 1024,
      Math.ceil((avenue ? 12 : city ? 2.4 : 1.65) * (camera.top - camera.bottom)),
    ),
  }
}

// Keep the texel grid aligned with the sun while the light volume moves.
// Crossing an update boundary then leaves the same twigs on the same pixels.
export function localBounds(point: THREE.Vector3, direction: THREE.Vector3, size: number) {
  const r = 112
  const camera = new THREE.OrthographicCamera(-r, r, r, -r, 0.5, 600)
  camera.position.copy(point).addScaledVector(direction, 300)
  camera.lookAt(point)
  camera.updateMatrixWorld()
  const step = (2 * r) / size
  const m = camera.matrixWorldInverse.elements
  for (const i of [12, 13]) m[i] = Math.round(m[i] / step) * step
  camera.matrixWorld.copy(camera.matrixWorldInverse).invert()
  camera.position.setFromMatrixPosition(camera.matrixWorld)
  camera.updateMatrixWorld()
  return { camera, width: size, height: size }
}

export function shadowTarget() {
  const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.magFilter = depth.minFilter = THREE.LinearFilter
  return new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthTexture: depth })
}

export function sceneryShadow(avenue = false) {
  const scene = new THREE.Scene()
  const foliage = new Map<THREE.Texture, THREE.MeshDepthMaterial>()
  const structure = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  structure.colorWrite = false
  const target = shadowTarget()
  const projection = new THREE.Matrix4()
  const uniforms = {
    canopyDepth: { value: null as THREE.DepthTexture | null },
    canopyProjection: { value: projection },
    canopyStrength: { value: 0 },
  }
  let last: THREE.Vector3 | undefined
  const centre = new THREE.Vector3()
  let cityScene = false
  let mobile = false
  function bind(root: THREE.Group, city = false, compact = false) {
    mobile = compact
    cityScene = city
    // Borrow the original buffers. Their lifetime belongs to the venue.
    for (const node of scene.children) if (node instanceof THREE.InstancedMesh) node.dispose()
    scene.clear()
    last = undefined
    for (const depth of foliage.values()) depth.dispose()
    foliage.clear()
    root.updateMatrixWorld()
    function add(obj: THREE.Object3D, building = false) {
      const solid = building || staticGroups.has(obj.name) || (avenue && city && landmarks.has(obj.name))
      if (
        obj instanceof THREE.Mesh &&
        (avenue
          ? obj.material.name?.startsWith('beishan-') ||
            obj.material.name === 'canopy' ||
            obj.material.name === 'lake-garden' ||
            obj.material.name === 'lake-verge' ||
            obj.name === 'lake-tree' ||
            (city && solid)
          : solid ||
            obj.material.name === 'canopy' ||
            obj.material.name === 'loop-willow' ||
            obj.material.name === 'loop-plane')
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
        const caster =
          obj instanceof THREE.InstancedMesh
            ? new THREE.InstancedMesh(obj.geometry, material, 0)
            : new THREE.Mesh(obj.geometry, material)
        if (caster instanceof THREE.InstancedMesh && obj instanceof THREE.InstancedMesh) {
          caster.instanceMatrix = obj.instanceMatrix
          caster.frustumCulled = false
          caster.onBeforeRender = () => {
            caster.count = obj.count
          }
        }
        caster.matrixAutoUpdate = false
        caster.matrix.copy(obj.matrixWorld)
        // Box3 reads the world matrix before the first render. A manually
        // copied local matrix alone leaves reverse-side casters at the origin.
        caster.matrixWorldNeedsUpdate = true
        scene.add(caster)
      }
      for (const child of obj.children) add(child, solid)
    }
    // On a touch device use just the driver-local atlas, including the
    // nearby facades. A second city-wide map would duplicate those shadows.
    if (avenue || !city || !compact) add(root)
    if (!scene.children.length && uniforms.canopyDepth.value) {
      target.dispose()
      uniforms.canopyDepth.value = null
    }
  }
  function capture(renderer: ShadowRenderer, sky: Conditions, restored: boolean, focus?: THREE.Vector3) {
    if (restored) last = undefined
    const direction = lightDirection(sky)
    uniforms.canopyStrength.value = !sky.night && scene.children.length ? (sky.dusk ? 0.47 : 0.36) : 0
    if (
      !uniforms.canopyStrength.value ||
      (last === direction && (!focus || centre.distanceToSquared(focus) < 28 ** 2))
    )
      return
    const limit = renderer.capabilities?.maxTextureSize ?? 4096
    if (focus) centre.copy(focus)
    const { camera, width, height } = focus
      ? localBounds(centre, direction, Math.min(limit, mobile ? 1152 : 2560))
      : shadowBounds(new THREE.Box3().setFromObject(scene), direction, avenue, cityScene)
    target.setSize(Math.min(limit, width), Math.min(limit, height))
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // The close-range map can resolve smaller offsets than the whole course.
    projection.elements[14] -= (avenue ? 0.36 : 1.4) / (camera.far - camera.near)
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(previous)
    uniforms.canopyDepth.value = target.depthTexture
    last = direction
  }
  return { bind, capture, uniforms }
}
