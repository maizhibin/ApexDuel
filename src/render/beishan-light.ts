import * as THREE from 'three'
import { hangzhouLength } from '../game/hangzhou.ts'
import type { Conditions } from '../game/setup.ts'
import { east, west } from './beishan.ts'
import { sceneryShadow } from './scenery-shadow.ts'

// Sample a close-range shadow in world space so the road, car body and
// windows respond to the same gaps in the foliage.
export const avenueLight = `
  uniform highp sampler2DShadow streetDepth;
  uniform mat4 streetProjection;
  uniform float streetSun;
  float planeShade(vec3 world){
    if(streetSun<=0.)return 0.;
    vec2 delta=world.xz-cameraPosition.xz;
    if(dot(delta,delta)>=5776.)return 0.;
    vec3 p=(streetProjection*vec4(world,1.)).xyz*.5+.5;
    if(any(lessThanEqual(p,vec3(0.)))||any(greaterThanEqual(p,vec3(1.))))return 0.;
    float falloff=1.-smoothstep(52.,76.,length(delta));
    return streetSun*falloff*(1.-texture(streetDepth,p));
  }
  float leafHash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float leafNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(leafHash(i),leafHash(i+vec2(1,0)),f.x),mix(leafHash(i+vec2(0,1)),leafHash(i+1.),f.x),f.y);
  }
`

// Reuse the asphalt quadrant at two physical scales. Keep the original
// lane paint and wheel tracks, including the tyre paths through the snow.
export const streetSurface = `
 #ifdef RACING_SURFACE
    uniform sampler2D streetMaterials;
    uniform sampler2D loopAsphalt;
    float grit(vec2 p){
      vec2 st=.008+.484*abs(2.*fract(p*.5)-1.);
      return texture2D(streetMaterials,st+vec2(0.,.5)).g;
    }
    float loopGrit(vec2 p){
      return texture2D(loopAsphalt,p).g;
    }
    float beishan(float s){
      if(s>${hangzhouLength / 2})s-=${hangzhouLength};
      return smoothstep(${west}.0,${west + 32}.0,s)*(1.-smoothstep(${east - 32}.0,${east}.0,s));
    }
    vec3 lakeRoad(vec3 base, vec2 lane,vec2 xz){
      float amount=beishan(lane.y);
      float micro=loopGrit(xz*.48);
      float patches=loopGrit(xz*.058+lane*.04);
      if(amount>0.) micro=mix(micro,grit(xz*.34),amount*.64);
      float aggregate=clamp(.51+micro*3.32+patches*2.14,.76,1.63);
      float shoulder=smoothstep(6.94,7.86,abs(lane.x));
      float paint=smoothstep(.22,.45,base.r);
      vec3 worn=base*vec3(1.19,1.142,1.045)*aggregate;
      worn=mix(worn,base*.87,paint*.61);
      return worn*(1.-.27*shoulder);
    }
 #endif
`

export function avenueLighting() {
  const maps = [sceneryShadow(true)]
  let root: THREE.Group | undefined
  let mobile = false
  let stale = [true, true]
  const streetSun = { value: 0 }
  const uniforms = {
    streetMaterials: { value: null as THREE.Texture | null },
    loopAsphalt: { value: null as THREE.Texture | null },
    streetDepth: { value: null as THREE.DepthTexture | null },
    streetProjection: { value: new THREE.Matrix4() },
    streetSun,
  }
  const vehicles = new WeakSet<THREE.Object3D>()
  const coated = new WeakSet<THREE.Material>()
  let enabled = false
  function car(root: THREE.Object3D) {
    if (!enabled || vehicles.has(root)) return
    vehicles.add(root)
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const m = obj.material
      if (!(m instanceof THREE.MeshStandardMaterial) || coated.has(m)) return
      coated.add(m)
      const prepare = m.onBeforeCompile
      const key = m.customProgramCacheKey()
      m.customProgramCacheKey = () => `${key}-beishan`
      m.onBeforeCompile = (shader, renderer) => {
        prepare.call(m, shader, renderer)
        Object.assign(shader.uniforms, uniforms)
        shader.vertexShader =
          'varying vec3 roadPosition;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
          #include <project_vertex>
          vec4 localCar=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            localCar=instanceMatrix*localCar;
          #endif
          roadPosition=(modelMatrix*localCar).xyz;
        `,
          )
        shader.fragmentShader =
          'varying vec3 roadPosition;\n' +
          avenueLight +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          outgoingLight*=mix(vec3(1.),vec3(.37,.43,.51),planeShade(roadPosition));
          #include <opaque_fragment>
        `,
          )
      }
      m.needsUpdate = true
    })
  }
  function bind(scene: THREE.Group, city: boolean, asphalt?: THREE.Texture | null, compact = false) {
    root = city ? scene : undefined
    mobile = compact
    stale = [true, true]
    if (enabled || city) for (const map of maps) map.bind(root ?? new THREE.Group(), city, compact)
    uniforms.streetDepth.value = null
    enabled = city
    streetSun.value = 0
    uniforms.streetMaterials.value = null
    uniforms.loopAsphalt.value = asphalt ?? null
    if (city)
      scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        if (obj.material.name === 'beishan-stone') uniforms.streetMaterials.value = obj.material.map
      })
    if (city) car(scene)
  }
  function expose(sky: Conditions) {
    streetSun.value = enabled && !sky.night && !sky.snow ? (sky.dusk ? 0.7 : 1) * (1 - sky.rain) : 0
  }
  function hide() {
    streetSun.value = 0
  }
  // Each split-screen driver has an independent cache. Reuse the first
  // when alone and allocate the second only on the first actual split view.
  function capture(
    renderer: Parameters<(typeof maps)[number]['capture']>[0],
    sky: Conditions,
    position: THREE.Vector3,
    pane: number,
  ) {
    if (!root || streetSun.value <= 0) return
    if (!maps[pane]) {
      maps[pane] = sceneryShadow(true)
      maps[pane].bind(root, true, mobile)
    }
    const map = maps[pane]
    map.capture(renderer, sky, stale[pane], position)
    stale[pane] = false
    uniforms.streetDepth.value = map.uniforms.canopyDepth.value
    uniforms.streetProjection.value = map.uniforms.canopyProjection.value
  }
  function invalidate() {
    stale.fill(true)
  }
  return { uniforms, bind, expose, car, hide, capture, invalidate }
}
