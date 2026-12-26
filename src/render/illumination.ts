import * as THREE from 'three'
import { barrier, type Circuit } from '../game/circuit.ts'
import type { Race } from '../game/race.ts'
import type { Visual } from './cars.ts'
import { batch, solid } from './graphics.ts'
import { place } from './road.ts'
import type { makeSky, Surfaces } from './surfaces.ts'

// Light fixtures at regular distances around a closed lap. The same spacing
// controls the pools of light on the asphalt. All halos share one draw call.
function floodlights(root: THREE.Group, circuit: Circuit, mat: Surfaces) {
  const lamps = batch(mat.base)
  const positions: number[] = []
  const leds = solid()
  const pairs = Math.round(circuit.length / 46)
  const spacing = circuit.length / pairs
  for (let i = 0; i < pairs; i++) {
    const pt = circuit.at(i * spacing - 22)
    for (const sign of [-1, 1]) {
      const post = sign * (barrier + 0.31)
      const lamp = post - sign * 1.74
      const base = place(pt, post, 0),
        top = place(pt, post, 9.4)
      lamps.beam(base, top, 0.16, '#737d8c')
      lamps.beam(place(pt, post, 8.44), place(pt, lamp, 9.4), 0.09, '#657386')
      lamps.beam(top, place(pt, lamp, 9.4), 0.16, '#9eacc1')
      lamps.beam(place(pt, lamp, 9.4, -1.32), place(pt, lamp, 9.4, 1.32), 0.42, '#343a4c')
      for (let j = -2; j <= 2; j++) {
        const x = 0.52 * j
        lamps.quad(
          place(pt, lamp - 0.27 * sign, 9.56, x - 0.237),
          place(pt, lamp - 0.27 * sign, 9.56, x + 0.237),
          place(pt, lamp - 0.11 * sign, 9.11, x + 0.237),
          place(pt, lamp - 0.11 * sign, 9.11, x - 0.237),
          '#fcfeff',
          leds,
        )
      }
      positions.push(...place(pt, lamp - 0.29 * sign, 9.32))
    }
    if ((i + 1) % 5 === 0) lamps.addTo(root)
  }
  lamps.addTo(root)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const halos = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      vertexShader: `
      varying float intensity;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        intensity=(1.-smoothstep(120.,320.,-view.z));
        gl_PointSize=clamp(4500./max(1.,-view.z),9.,240.);
        gl_Position=projectionMatrix*view;
      }`,
      fragmentShader: `
      varying float intensity;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=length(p);
        float glow=pow(max(0.,1.-r),3.)*.46+.85*exp(-30.*r*r)
            +exp(-abs(p.y)*46.)*max(0.,1.-abs(p.x));
        gl_FragColor=vec4(.65,.83,1.,intensity*glow);
      }`,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
    }),
  )
  halos.visible = false
  root.add(halos)
  return { halos, leds, spacing }
}

const lighting = `
  uniform float afterDark,overcast,ice,wetness,spacing;
  uniform int lampCount;
  uniform vec4 beams[6];
  uniform vec2 beamSlope[6];
  varying vec3 trackPoint;
  // A low, asymmetric distribution with a soft vertical cutoff. Resolve the
  // light on the receiving surface so it follows the track, kerbs and walls.
  float dippedBeams(){
    float power=0.;
    for(int i=0;i<6;i++){
      if(i>=lampCount) break;
      vec2 delta=trackPoint.xz-beams[i].xy;
      vec2 dir=beams[i].zw;
      float depth=dot(delta,dir)-2.;
      if(depth<0. || depth>88.) continue;
      float side=abs(dot(delta,vec2(-dir.y,dir.x)));
      float spread=.48+depth*.243;
      float offset=abs(side-.71-depth*.025);
      float road=beamSlope[i].x+beamSlope[i].y*(depth+2.);
      float height=1.-smoothstep(.74+depth*.007,1.15+depth*.018,trackPoint.y-road);
      float cone=1.-smoothstep(spread*.27,spread,offset);
      float core=1.-smoothstep(.2,1.,offset/(.29+depth*.116));
      float area=1.-smoothstep(0.,1.,offset/(.93+depth*.53));
      float fade=smoothstep(.12,3.5,depth)*(1.-smoothstep(9.,85.,depth));
      power+=(.24*area+.69*cone+.47*core)*fade*height;
    }
    return min(power,2.);
  }
`

// The circuit batches carry daylight in their vertex colours, with no normals.
// Apply precipitation and light in linear space before Three's fog and transfer.
const surface = `
  #ifdef RACING_SURFACE
    vec2 lane=vec2((vMapUv.x-.5)*15.6,vMapUv.y*31.2);
    float grain=outgoingLight.g;
    float pools=.5+.5*cos((lane.y+22.)*6.2831853/spacing);
    float pool=pools*pools*(.35+abs(lane.x)*.08);
    if(ice>.0){
      float tracks=abs(abs(abs(lane.x)-2.8)-.81);
      float rub=smoothstep(.03,.64,tracks+grain*.8);
      float edge=smoothstep(3.6,7.6,abs(lane.x));
      float dust=.30*rub+.064+edge*.5+(grain-.1)*1.86;
      dust+=.04*sin(lane.x*9.+.6*sin(lane.y*.42));
      outgoingLight=mix(outgoingLight*.8,vec3(.66,.77,.89),clamp(dust,.01,.92));
    }
    outgoingLight*=1.-.53*wetness;
  #else
    float pool=.29;
    #ifdef INFIELD
      outgoingLight=mix(outgoingLight,vec3(.63,.74,.86)*(.76+outgoingLight.g*.76),ice);
    #endif
    #ifdef TREES
      outgoingLight=mix(outgoingLight,vec3(.52,.625,.762),ice*clamp(outgoingLight.g*1.4,.1,.78));
    #endif
  #endif
  vec3 sunlit=mix(vec3(1.),vec3(.55,.655,.78),overcast);
  vec3 moonlit=vec3(.055,.082,.153)+vec3(.21,.30,.425)*pool;
  #ifdef BILLBOARD
    moonlit+=vec3(.147,.162,.18);
  #endif
  float headlights=dippedBeams();
  vec3 beam=vec3(1.,.976,.924)*headlights*mix(.23,.94,afterDark);
  outgoingLight*=mix(sunlit,moonlit,afterDark)+beam;
  #ifdef RACING_SURFACE
    if(reflectAmount>.001){
      vec4 projected=mirrorProjection*vec4(trackPoint,1.);
      vec2 st=projected.xy/projected.w*.5+.5;
      float micro=clamp(grain-.106,-.10,.125);
      float patchiness=.5+.5*sin(lane.x*1.3+sin(lane.y+lane.x)) * cos(lane.y*1.6);
      float sheen=mix(.55,1.,patchiness);
      st+=vec2(.034*micro,.12*micro+.002*sin(lane.y*43.));
      float width=.002+.012*abs(micro);
      vec3 reflected=texture2D(mirrorImage,st).rgb*.5;
      reflected+=texture2D(mirrorImage,st+vec2(0.,width)).rgb*.25;
      reflected+=texture2D(mirrorImage,st-vec2(0.,width)).rgb*.25;
      float grazing=1.-max(0.,normalize(cameraPosition-trackPoint).y);
      float reflectivity=(.11+.53*grazing*grazing)*reflectAmount*sheen;
      outgoingLight=mix(outgoingLight,reflected,reflectivity)+beam*(.062+micro*.36)*wetness;
    }
  #endif
`

export function illumination(
  scene: THREE.Scene,
  sky: ReturnType<typeof makeSky>,
  sun: THREE.DirectionalLight,
  ambient: THREE.HemisphereLight,
) {
  const u = {
    afterDark: { value: 0 },
    overcast: { value: 0 },
    ice: { value: 0 },
    wetness: { value: 0 },
    spacing: { value: 46 },
    beams: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    beamSlope: { value: Array.from({ length: 6 }, () => new THREE.Vector2()) },
    lampCount: { value: 0 },
    mirrorProjection: { value: new THREE.Matrix4() },
    mirrorImage: { value: null as THREE.Texture | null },
    reflectAmount: { value: 0 },
  }
  const spot = new THREE.SpotLight(0xe6efff, 0, 66, 0.34, 0.7, 1.64)
  scene.add(spot, spot.target)
  let lamps: ReturnType<typeof floodlights>
  let materials: Surfaces
  function bind(root: THREE.Group, circuit: Circuit, mat: Surfaces) {
    materials = mat
    sky.material.uniforms.lowland.value = !circuit.country ? 0 : circuit.country === '奥地利' ? 0.36 : 1
    lamps = floodlights(root, circuit, mat)
    u.spacing.value = lamps.spacing
    const bound = new Set<THREE.Material>()
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const m = obj.material
      if (
        !(m instanceof THREE.MeshBasicMaterial) ||
        bound.has(m) ||
        m === lamps.leds ||
        m === mat.shadow ||
        (!m.vertexColors && m.map !== mat.grass.map)
      )
        return
      bound.add(m)
      const kind =
        m === mat.road
          ? 'RACING_SURFACE'
          : m.map === mat.grass.map || m === mat.gravel
            ? 'INFIELD'
            : m.alphaTest > 0
              ? 'TREES'
              : m.map && m !== mat.fence
                ? 'BILLBOARD'
                : 'SCENERY'
      m.customProgramCacheKey = () => kind
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, u)
        shader.vertexShader =
          'varying vec3 trackPoint;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            'trackPoint=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>',
          )
        shader.fragmentShader =
          `#define ${kind}
          ${lighting}
          #ifdef RACING_SURFACE
          uniform float reflectAmount;
          uniform mat4 mirrorProjection;
          uniform sampler2D mirrorImage;
          #endif
        ` +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `${surface}\n#include <opaque_fragment>`,
          )
      }
    })
  }

  const mist = new THREE.Color()
  const clear = new THREE.Color(0x95b8cc)
  const rain = new THREE.Color(0x8d9fae)
  const snow = new THREE.Color(0xd5e4f4)
  let lastSky = -1
  function update(race: Race) {
    const s = race.sky
    const shade = s.snow ? 1 : s.rain
    u.afterDark.value = sky.material.uniforms.night.value = Number(s.night)
    u.ice.value = sky.material.uniforms.snow.value = Number(s.snow)
    u.overcast.value = sky.material.uniforms.clouds.value = shade
    u.wetness.value = s.water
    lamps.halos.visible = s.night
    lamps.leds.color.setHex(s.night ? 0xffffff : 0x9ca5ab)
    materials.shadow.opacity = 0.37 * (s.night ? 0.07 : 1 - 0.81 * shade)
    const fog = scene.fog as THREE.FogExp2
    mist.copy(clear).lerp(s.snow ? snow : rain, shade)
    if (s.night) mist.setHex(s.snow ? 0x263951 : 0x101c33)
    fog.color.copy(mist)
    fog.density = 0.0031 + 0.0037 * shade + (s.snow ? 0.0017 : 0) + (s.night ? 0.0009 : 0)
    ambient.color.setHex(s.night ? 0xabcaff : 0xeaf6ff)
    ambient.groundColor.setHex(s.night ? 0x41384d : s.snow ? 0xc3d2e6 : 0x858394)
    ambient.intensity = s.night ? 0.68 : 1.23 + 0.17 * shade
    sun.color.setHex(s.night ? 0xc9dcff : 0xfff6e6)
    sun.intensity = s.night ? 0.94 : 2.45 - 1.62 * shade
    u.lampCount.value = 0
    spot.intensity = 0
    // Refresh the environment when the light changes, never once per wheel
    // or once per frame during a shower.
    const key = 4 * Number(s.night) + 2 * Number(s.snow) + Number(shade > 0.5)
    const changed = key !== lastSky
    lastSky = key
    return changed
  }

  function focus(race: Race, models: Visual[], player: number) {
    let n = 0
    for (const car of race.cars) {
      const g = models[car.id].group
      if (!car.lights || (!g.visible && car.id !== player)) continue
      const angle = g.rotation.y
      u.beamSlope.value[n].set(g.position.y, Math.tan(g.rotation.x))
      u.beams.value[n++].set(g.position.x, g.position.z, -Math.sin(angle), -Math.cos(angle))
    }
    u.lampCount.value = n
    const g = models[player].group
    normal.set(0, 1, 0).applyQuaternion(g.quaternion)
    origin.copy(g.position)
    spot.position.set(0, 0.62, -2.54).applyQuaternion(g.quaternion).add(g.position)
    spot.target.position.set(0, 0.43, -24).applyQuaternion(g.quaternion).add(g.position)
    spot.intensity = race.cars[player].lights ? (race.sky.night ? 126 : 48) : 0
  }
  // Each view reflects about its driver's local road plane. Split-screen
  // drivers can be on different slopes and at very different elevations.
  const normal = new THREE.Vector3()
  const origin = new THREE.Vector3()
  const water = new THREE.WebGLRenderTarget(1, 1)
  const mirror = new THREE.PerspectiveCamera()
  const aim = new THREE.Vector3()
  function reflect(
    renderer: THREE.WebGLRenderer,
    cam: THREE.PerspectiveCamera,
    width: number,
    height: number,
  ) {
    if (u.wetness.value < 0.012) return
    const scale = Math.min(0.52, 725 / width, 410 / height)
    water.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
    mirror.copy(cam, false)
    mirror.position.sub(origin).reflect(normal).add(origin)
    cam.getWorldDirection(aim).reflect(normal)
    mirror.up.set(0, 1, 0).applyQuaternion(cam.quaternion).reflect(normal)
    mirror.lookAt(aim.add(mirror.position))
    mirror.updateMatrixWorld()
    u.mirrorProjection.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    const hidden = [
      materials.road,
      materials.paint,
      materials.finish,
      materials.grass,
      materials.gravel,
      materials.shadow,
    ]
    for (const m of hidden) m.visible = false
    renderer.setRenderTarget(water)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    for (const m of hidden) m.visible = true
    u.mirrorImage.value = water.texture
    u.reflectAmount.value = u.wetness.value
  }
  function clearReflection() {
    u.reflectAmount.value = 0
    u.mirrorImage.value = null
  }
  return { bind, update, focus, reflect, clearReflection }
}
