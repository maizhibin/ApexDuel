import * as THREE from 'three'
import { hangzhouLength } from '../game/hangzhou.ts'
import type { Conditions } from '../game/setup.ts'
import { east, west } from './beishan.ts'
import { sceneryShadow } from './scenery-shadow.ts'

// A single depth capture of just the avenue retains the gaps between twigs
// that disappear when a 12 km city shares one texture. The map is sampled
// in world space, so foliage, cars and pavement agree even in split screen.
export const avenueLight = `
  uniform highp sampler2DShadow streetDepth;
  uniform mat4 streetProjection;
  uniform float streetSun;
  float planeShade(vec3 world){
    if(streetSun<=0.)return 0.;
    vec3 p=(streetProjection*vec4(world,1.)).xyz*.5+.5;
    if(any(lessThanEqual(p,vec3(0.)))||any(greaterThanEqual(p,vec3(1.))))return 0.;
    return streetSun*(1.-texture(streetDepth,p));
  }
`

// Reuse the asphalt quadrant at two physical scales. Keep the original
// lane paint and wheel tracks, including the tyre paths through the snow.
export const streetSurface = `
 #ifdef RACING_SURFACE
    uniform sampler2D streetMaterials;
    float grit(vec2 p){
      vec2 st=.008+.484*abs(2.*fract(p*.5)-1.);
      return texture2D(streetMaterials,st+vec2(0.,.5)).g;
    }
    float beishan(float s){
      if(s>${hangzhouLength / 2})s-=${hangzhouLength};
      return smoothstep(${west}.0,${west + 32}.0,s)*(1.-smoothstep(${east - 32}.0,${east}.0,s));
    }
    vec3 lakeRoad(vec3 base, vec2 lane,vec2 xz){
      float amount=beishan(lane.y);
      if(amount<=0.)return base;
      float micro=grit(xz*.33);
      float patches=grit(xz*.054+lane*.04);
      float aggregate=clamp(.35+micro*4.+patches*2.,.52,1.98);
      float shoulder=smoothstep(6.97,7.82,abs(lane.x));
      float paint=smoothstep(.22,.46,base.r);
      vec3 worn=base*vec3(1.13,1.11,1.)*aggregate;
      worn=mix(worn,base*.79,paint*.37);
      worn*=1.-.47*shoulder;
      return mix(base,worn,amount);
    }
 #endif
`

export function avenueLighting() {
  const near = sceneryShadow(true)
  const streetSun = { value: 0 }
  const uniforms = {
    streetMaterials: { value: null as THREE.Texture | null },
    streetDepth: near.uniforms.canopyDepth,
    streetProjection: near.uniforms.canopyProjection,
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
  function bind(root: THREE.Group, city: boolean) {
    if (enabled || city) near.bind(city ? root : new THREE.Group())
    enabled = city
    streetSun.value = 0
    uniforms.streetMaterials.value = null
    if (city) car(root)
  }
  function expose(sky: Conditions) {
    streetSun.value = enabled && !sky.night && !sky.snow ? (sky.dusk ? 0.7 : 1) * (1 - sky.rain) : 0
  }
  function hide() {
    streetSun.value = 0
  }
  return { uniforms, bind, expose, car, hide, capture: near.capture }
}
