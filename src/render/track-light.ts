import * as THREE from 'three'
import { localBounds, type ShadowRenderer, shadowTarget } from './scenery-shadow.ts'
import type { Surfaces } from './surfaces.ts'

// The close map follows each driver, even across a replay cut. With a 112 m
// half extent and a 24 m reuse radius, the central 88 m are always covered.
export const trackShade = `
  uniform mat4 localProjection;
  uniform vec3 localFocus;
  uniform highp sampler2DShadow localDepth;
  uniform float localSun, localPixel;
  float localShade(vec3 point){
    if(localSun<=0.) return 0.;
    vec3 delta=point-localFocus;
    float d2=dot(delta,delta);
    if(d2>=6400.) return 0.;
    vec3 p=(localProjection*vec4(point,1.)).xyz*.5+.5;
    if(any(lessThanEqual(p,vec3(0.)))||any(greaterThanEqual(p,vec3(1.))))return 0.;
    float coverage=1.-smoothstep(2500.,6400.,d2);
    float sun;
    if(localPixel==0. || d2>2500.) {
      sun=texture(localDepth,p);
    }else{
      vec3 t=vec3(.83,.39,0.)*localPixel;
      sun=.25*(texture(localDepth,p+t)+texture(localDepth,p-t)
          +texture(localDepth,p+vec3(-t.y,t.x,0.))+texture(localDepth,p+vec3(t.y,-t.x,0.)));
    }
    return (1.-sun)*localSun*coverage;
  }
`

type Casters = Pick<Surfaces, 'base' | 'grass'>

function tile() {
  return {
    target: shadowTarget(),
    projection: new THREE.Matrix4(),
    centre: new THREE.Vector3(),
    direction: undefined as THREE.Vector3 | undefined,
  }
}

export function trackField() {
  const uniforms = {
    localProjection: { value: new THREE.Matrix4() },
    localFocus: { value: new THREE.Vector3() },
    localDepth: { value: null as THREE.DepthTexture | null },
    localPixel: { value: 0 },
    localSun: { value: 0 },
  }
  const tiles: ReturnType<typeof tile>[] = []
  const scene = new THREE.Scene()
  const structure = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false })
  const leaves = new THREE.MeshDepthMaterial({
    side: THREE.DoubleSide,
    alphaTest: 0.5,
    colorWrite: false,
  })
  const borrowed = new WeakMap<THREE.Mesh, THREE.Mesh>()
  let root: THREE.Group | undefined
  let surfaces: Casters | undefined
  let mobile = false

  function invalidate() {
    for (const t of tiles) t.direction = undefined
    uniforms.localSun.value = 0
  }

  function bind(course?: THREE.Group, materials?: Casters, compact = false) {
    root = course
    surfaces = materials
    mobile = compact
    invalidate()
    uniforms.localDepth.value = null
    leaves.map = null
    scene.clear()
    if (!course) {
      for (const t of tiles) t.target.dispose()
      tiles.length = 0
    }
  }

  // The guardrails and terrain stream in and out. Gather live buffers only
  // when the light moves. Never hold a disposed chunk as a permanent caster.
  function gather() {
    if (!root || !surfaces) return
    const { base, grass } = surfaces
    root.updateMatrixWorld()
    root.traverseVisible((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return
      const m = obj.material
      const canopy = m.name === 'canopy'
      const hill = m === grass && obj.geometry instanceof THREE.PlaneGeometry
      if (!canopy && m !== base && !hill) return
      if (canopy) leaves.map = m.map
      let mesh = borrowed.get(obj)
      if (!mesh) {
        mesh = new THREE.Mesh(obj.geometry, canopy ? leaves : structure)
        mesh.matrixAutoUpdate = false
        borrowed.set(obj, mesh)
      }
      mesh.matrix.copy(obj.matrixWorld)
      if (hill) mesh.matrix.elements[13] -= 0.65
      mesh.matrixWorldNeedsUpdate = true
      scene.add(mesh)
    })
  }
  function capture(
    renderer: ShadowRenderer,
    point: THREE.Vector3,
    pane: number,
    sun: THREE.Vector3,
    strength: number,
  ) {
    uniforms.localSun.value = root ? strength : 0
    if (!root || strength <= 0) return
    tiles[pane] ??= tile()
    const t = tiles[pane]
    const size = Math.min(renderer.capabilities?.maxTextureSize ?? 2048, mobile ? 1024 : 2048)
    if (t.direction !== sun || t.centre.distanceToSquared(point) >= 24 ** 2) {
      const { camera } = localBounds(point, sun, size)
      t.target.setSize(size, size)
      t.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      t.projection.elements[14] -= (mobile ? 0.45 : 0.24) / (camera.far - camera.near)
      gather()
      const previous = renderer.getRenderTarget()
      try {
        renderer.setRenderTarget(t.target)
        renderer.render(scene, camera)
      } finally {
        renderer.setRenderTarget(previous)
        scene.clear()
      }
      t.centre.copy(point)
      t.direction = sun
    }
    uniforms.localFocus.value.copy(point)
    uniforms.localPixel.value = mobile ? 0 : 1 / size
    uniforms.localProjection.value = t.projection
    uniforms.localDepth.value = t.target.depthTexture
  }
  return { bind, capture, invalidate, uniforms }
}
