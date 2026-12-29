import * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import { lightInterval } from './daylight.ts'
import type { Surfaces } from './surfaces.ts'
import { exposure } from './track-atmosphere.ts'
import { type trackField, trackShade } from './track-light.ts'

function probe(compact: boolean) {
  const buffer = new THREE.WebGLCubeRenderTarget(compact ? 64 : 128, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  })
  const camera = new THREE.CubeCamera(0.15, 76, buffer)
  return { camera, buffer, at: -1 }
}

// Keep the existing broad, filtered scene lighting. These small probes
// supply sharper moving details for glass, clearcoat and polished metal.
// They are only rebuilt on crossing a marker, never for turning the camera.
export function trackReflections(world: THREE.Scene, sky: THREE.Mesh) {
  // A probe renders six views. Cull once and borrow just the static meshes
  // in range so those views don't walk the entire track or either car.
  const scene = new THREE.Scene()
  scene.matrixWorldAutoUpdate = false
  scene.fog = world.fog
  const dome = new THREE.Mesh(sky.geometry, sky.material)
  dome.renderOrder = sky.renderOrder
  dome.frustumCulled = false
  const borrowed = new WeakMap<THREE.Mesh, THREE.Mesh>()
  const sphere = new THREE.Sphere()
  const here = new THREE.Vector3()
  const uniforms = {
    coatA: { value: null as THREE.CubeTexture | null },
    coatB: { value: null as THREE.CubeTexture | null },
    anchorA: { value: new THREE.Vector3() },
    anchorB: { value: new THREE.Vector3() },
    coatMix: { value: 0 },
    coatPower: { value: 0 },
  }
  const cache: ReturnType<typeof probe>[][] = []
  let course: THREE.Group | undefined
  let surfaces: Surfaces | undefined
  let compact = false
  function invalidate() {
    uniforms.coatPower.value = 0
    for (const pair of cache) for (const p of pair) p.at = -1
  }
  function bind(root?: THREE.Group, mat?: Surfaces, mobile = false) {
    course = root
    surfaces = mat
    compact = mobile
    invalidate()
    if (!root) {
      for (const pair of cache) for (const p of pair) p.buffer.dispose()
      cache.length = 0
      uniforms.coatA.value = uniforms.coatB.value = null
    }
  }

  function capture(
    renderer: THREE.WebGLRenderer,
    circuit: Circuit,
    distance: number,
    pane: number,
    energy: number,
  ) {
    if (!course || !surfaces) return
    const { first, second, step, blend } = lightInterval(distance, circuit.length, compact ? 24 : 16)
    cache[pane] ??= [probe(compact), probe(compact)]
    const pair = cache[pane]
    const a = pair[first % 2],
      b = pair[second % 2]
    if (a.at !== first || b.at !== second) {
      // Road chunks stream in and out around each driver. Only retain live
      // meshes for the duration of this update. Never capture cars or guides.
      const { base, grass, road, paint, finish } = surfaces
      const center = circuit.at(distance)
      here.set(center.x, center.height, center.z)
      scene.add(dome)
      course.updateMatrixWorld()
      course.traverseVisible((obj) => {
        if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return
        const m = obj.material
        if (
          m !== base &&
          m !== grass &&
          m !== road &&
          m !== paint &&
          m !== finish &&
          m.name !== 'track-fixture' &&
          m.name !== 'canopy' &&
          m.name !== 'city-facade'
        )
          return
        const g = obj.geometry
        if (!g.boundingSphere) g.computeBoundingSphere()
        sphere.copy(g.boundingSphere).applyMatrix4(obj.matrixWorld)
        if (sphere.distanceToPoint(here) > 76 + step + 2) return
        let mesh = borrowed.get(obj)
        if (!mesh) {
          mesh = new THREE.Mesh(g, m)
          borrowed.set(obj, mesh)
        }
        mesh.matrixWorld.copy(obj.matrixWorld)
        scene.add(mesh)
      })
      function refresh(p: ReturnType<typeof probe>, index: number) {
        if (p.at === index) return
        const row = circuit.at(index * step)
        p.camera.position.set(row.x, row.height + 1.17, row.z)
        p.camera.update(renderer, scene)
        p.at = index
      }
      try {
        refresh(a, first)
        refresh(b, second)
      } finally {
        scene.clear()
      }
    }
    uniforms.coatA.value = a.buffer.texture
    uniforms.coatB.value = b.buffer.texture
    uniforms.anchorA.value = a.camera.position
    uniforms.anchorB.value = b.camera.position
    uniforms.coatMix.value = blend
    uniforms.coatPower.value = energy
  }
  return { bind, capture, invalidate, uniforms }
}

// Trace against an approximate tree line so the image slides along the
// body between sample points. Look up the sky further out than the rails.
const reflection = `
  uniform samplerCube coatA,coatB;
  uniform vec3 anchorA,anchorB;
  uniform float coatMix,coatPower,wetness;
  uniform int lampCount;
  uniform vec4 beams[6],fixtures[6];
  uniform vec3 beamSlope[6];
  varying vec3 panelCoord;
  // Panel coordinates keep water beads attached to the moving car.
  // Fade to a smooth water film once a bead is narrower than a pixel.
  float droplet(vec3 pos) {
    vec3 uv=pos*32.;
    float pixel=length(fwidth(uv));
    if(pixel>.59 || wetness<=.001)return 0.;
    vec3 h=fract(floor(uv)*vec3(.1031,.103,.0973));
    h+=dot(h,h.yxz+33.33);
    h=fract((h.xxy+h.yzz)*h.zyx);
    vec3 q=(fract(uv)-.5-(h-.5)*.51)/(.093+.126*h.y);
    float r=dot(q,q);
    float coverage=1.-smoothstep(.43,1.09,r);
    float sparkle=smoothstep(-.12,.56,dot(q,vec3(.52,.68,-.5)));
    return wetness*coverage*(sparkle-.16)*(1.-smoothstep(.14,.59,pixel));
  }
  // Headlamps and brake lights from a nearby rival are too transient for
  // a cached probe. Reuse the road's lamp poses for their specular glints.
  vec3 lampReflection(vec3 p,vec3 ray,vec3 normal) {
    vec3 sum=vec3(0.);
    for(int i=0;i<6;i++){
      if (i>=lampCount)break;
      vec2 d=p.xz-beams[i].xy;
      vec2 dir=beams[i].zw;
      float along=dot(d,dir);
      if (abs(along)<2.62 || abs(along)>24.)continue;
      vec4 lamp=fixtures[i];
      bool rear=along<0.;
      if(!rear && lamp.x<.5)continue;
      vec2 right=vec2(-dir.y,dir.x);
      float axle=rear?-lamp.z:lamp.z;
      float width=rear?lamp.w:.71;
      vec3 tint=rear?vec3(1.,.033,.014)*lamp.y:vec3(.79,.90,1.)*1.3;
      for(int j=0;j<2;j++){
        vec2 lens=dir*axle+right*width*(j==0?-1.:1.);
        float rise=beamSlope[i].x+dot(beamSlope[i].yz,lens)+(rear?.77:.61)-p.y;
        vec2 delta=lens-d;
        vec3 toLens=vec3(delta.x,rise,delta.y);
        float d2=dot(toLens,toLens);
        vec3 l=toLens*inversesqrt(max(.01,d2));
        float angle=max(dot(l,normal),0.);
        float aiming=abs(dot(l.xz,dir));
        float cone=rear?.38+.62*aiming:smoothstep(.64,.97,aiming);
        float glint=pow(clamp(dot(l,ray),0.,1.),185.);
        sum+=tint*(cone*angle*(.13+18.*glint)/(1.+.085*d2));
      }
    }
    return sum;
  }
  vec3 localReflection(vec3 p,vec3 ray,float level){
    float range=mix(17.,54.,smoothstep(.36,.86,ray.y));
    vec3 hit=p+ray*range;
    vec3 a=textureLod(coatA,hit-anchorA,level).rgb;
    vec3 b=textureLod(coatB,hit-anchorB,level).rgb;
    vec3 env=mix(a,b,coatMix);
    return env*(.78+1.48*smoothstep(.036,.70,env.g))*coatPower;
  }
`

const lacquer = `
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
    if(coatPower>0. && dot(vViewPosition,vViewPosition)<2025.){
      vec3 bounce=reflect(-geometryViewDir,geometryNormal);
      vec3 ray=(vec4(bounce,0.)*viewMatrix).xyz;
      float range=1.-smoothstep(12.,45.,length(vViewPosition));
      vec3 detail=localReflection(bodyPoint,ray,clamp(9.*material.roughness,.5,3.3));
      vec3 normalWorld=(vec4(geometryNormal,0.)*viewMatrix).xyz;
      vec3 lamps=lampReflection(bodyPoint,ray,normalWorld);
      // Blend the reflected scene out before a rival reaches its low-detail model.
      radiance=mix(radiance,detail+lamps,range*.73);
      #ifdef USE_CLEARCOAT
        vec3 layer=localReflection(bodyPoint,ray,.63-.36*wetness);
        float bead=droplet(panelCoord);
        layer=layer*(1.58+.42*wetness)+vec3(.87,.938,1.)*bead*min(1.,.15+layer.g*2.9)*5.6;
        clearcoatRadiance=mix(clearcoatRadiance,max(vec3(0.),layer+lamps),range);
      #endif
    }
  #endif
`

// Intercept the physical material's light inputs. Diffuse decals keep their
// hue, the top coat keeps its Fresnel response, and emission is never shaded.
export function carLighting(
  field: ReturnType<typeof trackField>,
  probes: ReturnType<typeof trackReflections>,
  lights: {
    lampCount: { value: number }
    beams: { value: THREE.Vector4[] }
    fixtures: { value: THREE.Vector4[] }
    beamSlope: { value: THREE.Vector3[] }
    wetness: { value: number }
  },
) {
  const { lampCount, beams, fixtures, beamSlope, wetness } = lights
  const painted = new WeakSet<THREE.Material>()
  return (root: THREE.Object3D, main: THREE.WebGLRenderer, room?: THREE.Matrix4) => {
    const canvas = main.domElement
    let changed = false
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const m = node.material
      if (!(m instanceof THREE.MeshStandardMaterial) || painted.has(m)) return
      painted.add(m)
      changed = true
      const glossy = !room && (m instanceof THREE.MeshPhysicalMaterial || m.roughness <= 0.32)
      const prior = m.onBeforeCompile
      const key = m.customProgramCacheKey()
      m.customProgramCacheKey = () => key + (glossy ? '-track-gloss' : '-track-matte')
      m.onBeforeCompile = (shader, renderer) => {
        prior.call(m, shader, renderer)
        // The garage uses a separate renderer and its own studio light rig.
        if (renderer.domElement !== canvas) return
        Object.assign(shader.uniforms, field.uniforms)
        if (room) {
          shader.uniforms.localProjection = { value: room }
          shader.uniforms.localFocus = { value: new THREE.Vector3() }
        }
        shader.uniforms.coatPower = probes.uniforms.coatPower
        if (glossy) {
          Object.assign(shader.uniforms, probes.uniforms, {
            lampCount,
            beams,
            fixtures,
            beamSlope,
            wetness,
          })
          shader.vertexShader =
            'varying vec3 panelCoord;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              'panelCoord=position;\n#include <begin_vertex>',
            )
        }
        shader.fragmentShader =
          trackShade +
          exposure +
          (glossy ? reflection : 'uniform float coatPower;\n') +
          shader.fragmentShader
            .replace(
              '#include <lights_fragment_maps>',
              `
            #include <lights_fragment_maps>
            vec3 bodyPoint=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
            ${glossy ? lacquer : ''}
          `,
            )
            .replace(
              '#include <lights_fragment_end>',
              `
            #include <lights_fragment_end>
            float mask=localShade(bodyPoint);
            float direct=1.-.975*mask;
            reflectedLight.directDiffuse*=direct;
            reflectedLight.directSpecular*=direct;
            reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.62,.71,.83),mask);
            #ifdef USE_CLEARCOAT
              clearcoatSpecularDirect*=direct;
            #endif
          `,
            )
            .replace(
              '#include <opaque_fragment>',
              `
            if(coatPower>0.)outgoingLight=develop(outgoingLight*1.045);
            #include <opaque_fragment>
          `,
            )
      }
      m.needsUpdate = true
    })
    return changed
  }
}
