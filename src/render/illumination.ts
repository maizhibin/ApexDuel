import * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import type { Race } from '../game/race.ts'
import { auroraNoise } from './aurora.ts'
import { avenueLight, avenueLighting, streetSurface } from './beishan-light.ts'
import { lakeArea, lakeHorizon } from './beishan-sky.ts'
import type { Visual } from './cars.ts'
import { lightDirection, localLighting, probeKey } from './daylight.ts'
import { batch, solid } from './graphics.ts'
import { place } from './road.ts'
import { sceneryShadow } from './scenery-shadow.ts'
import type { makeSky, Surfaces } from './surfaces.ts'
import { atmosphere, exposure, trackFinish, trackMaterials } from './track-atmosphere.ts'
import { trackHorizon } from './track-horizon.ts'
import { trackField, trackShade } from './track-light.ts'
import { carLighting, trackReflections } from './track-reflections.ts'
import type { Loop } from './west-lake-loop.ts'

// Light fixtures at regular distances around a closed lap. The same spacing
// controls the pools of light on the asphalt. All halos share one draw call.
function floodlights(root: THREE.Group, circuit: Circuit, mat: Surfaces) {
  const city = circuit.series === 'city'
  const lamps = batch(mat.base)
  const positions: number[] = []
  const leds = solid()
  leds.name = 'track-fixture'
  const pairs = Math.round(circuit.length / 46)
  const spacing = circuit.length / pairs
  for (let i = 0; i < pairs; i++) {
    // Keep the T13 grid visible. Out in the forest rely on headlights
    // and the moon rather than lining twenty kilometres with floodlights.
    if (circuit.series === 'ring' && i > 2 && i < pairs - 1) continue
    const pt = circuit.at(i * spacing - 22)
    for (const sign of [-1, 1]) {
      if (city) {
        const side = sign * 9.15
        const base = place(pt, side)
        const dir = circuit.reversed ? -1 : 1
        if (streetNetwork().nearest(base[0] * dir, base[2] * dir).edge < 1.8) continue
        // Curved municipal arms reach over the curb. No floodlight towers
        // crossing a side street or spilling onto the lake.
        lamps.beam(base, place(pt, side, 7.35), 0.126, '#4e5d63')
        lamps.beam(base, place(pt, side, 0.95), 0.24, '#35434b')
        lamps.beam(place(pt, side, 6.75), place(pt, side - sign * 0.84, 7.73), 0.095, '#85979b')
        lamps.beam(
          place(pt, side - sign * 0.84, 7.73),
          place(pt, side - sign * 2.32, 8.1),
          0.104,
          '#b0b9bc',
        )
        lamps.beam(
          place(pt, side - sign * 2.1, 8.05),
          place(pt, side - sign * 2.92, 8.07),
          0.29,
          '#536166',
        )
        lamps.quad(
          place(pt, side - sign * 2.14, 7.89, -0.13),
          place(pt, side - sign * 2.14, 7.89, 0.13),
          place(pt, side - sign * 2.88, 7.91, 0.13),
          place(pt, side - sign * 2.88, 7.91, -0.13),
          '#fff2d3',
          leds,
        )
        positions.push(...place(pt, side - sign * 2.52, 7.81))
        continue
      }
      const post = sign * (circuit.vergeAt(i * spacing - 22, sign).wall + 0.31)
      const lamp = post - sign * 1.74
      const base = place(pt, post, 0),
        top = place(pt, post, 9.4)
      if (circuit.series === 'f1' || circuit.elevation)
        base[1] = Math.min(base[1], circuit.groundAt(base[0], base[2]) - 0.12)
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
      uniforms: { lampPower: { value: 0 } },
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
      uniform float lampPower;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=length(p);
        float glow=pow(max(0.,1.-r),3.)*.46+.85*exp(-30.*r*r)
            +exp(-abs(p.y)*46.)*max(0.,1.-abs(p.x));
        gl_FragColor=vec4(.65,.83,1.,intensity*glow*lampPower);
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

// Mapped walls, paving and shopfronts all use the same vertex inputs. Change
// illumination with a per-material uniform instead of linking a new shader
// for each style in both the camera and its mirrors.
const finishes = ['SCENERY', 'ESTATE', 'CITY_FACADE', 'SHOP', 'BILLBOARD', 'PAVEMENT']
const lighting = `
  #ifdef MAPPED_FINISH
    uniform int finishType;
    ${finishes.map((f, i) => `const int TYPE_${f} = ${i};`).join('\n')}
  #endif
  uniform float afterDark,dusk,overcast,ice,wetness,spacing,ringLength;
  uniform vec3 lightDir;
  uniform float canopyStrength;
  uniform mat4 canopyProjection;
  uniform highp sampler2DShadow canopyDepth;
  uniform int lampCount;
  uniform vec4 beams[6];
  uniform vec3 beamSlope[6];
  uniform vec4 fixtures[6];
  varying vec3 trackPoint;
  // A low, asymmetric distribution with a soft vertical cutoff. Resolve the
  // light on the receiving surface so it follows the track, kerbs and walls.
  vec2 carLights(){
    vec2 power=vec2(0.);
    for(int i=0;i<6;i++){
      if(i>=lampCount) break;
      vec2 delta=trackPoint.xz-beams[i].xy;
      vec2 dir=beams[i].zw;
      float along=dot(delta,dir);
      float side=abs(dot(delta,vec2(-dir.y,dir.x)));
      vec4 lamp=fixtures[i];
      #ifdef RACING_SURFACE
        // Spill beneath the rear lenses, separate from the reflected image.
        // Braking still lights the road with the front projectors off.
        float back=-along-lamp.z;
        if(back>-.35 && back<3.5){
          float red=1.-smoothstep(.04,.53+.21*back,abs(side-lamp.w));
          float taper=1.-smoothstep(.0,1.09+1.39*wetness,back);
          power.y+=lamp.y*red*taper;
        }
      #endif
      float depth=along-2.;
      if(depth<0. || depth>88. || lamp.x==0.) continue;
      float spread=.51+depth*.243;
      float offset=abs(side-.71-depth*.025);
      float road=beamSlope[i].x+dot(beamSlope[i].yz,delta);
      float height=1.-smoothstep(.63+depth*.004,1.11+depth*.014,trackPoint.y-road);
      height*=smoothstep(-3.-depth*.041,-.58,trackPoint.y-road);
      float cone=1.-smoothstep(spread*.27,spread,offset);
      float core=1.-smoothstep(.2,1.,offset/(.29+depth*.116));
      float area=1.-smoothstep(0.,1.,offset/(.93+depth*.53));
      float fade=smoothstep(.14,3.45,depth)*(1.-smoothstep(6.,85.,depth))/(1.+.00076*depth*depth);
      power.x+=(.24*area+.69*cone+.47*core)*fade*height;
    }
    return power/(1.+.23*power);
  }
`

// The circuit batches carry baked vertex colours. Geometric derivatives
// recover the actual road and wall planes without enlarging the mesh buffers.
const roadLight = `
  // World-space wet patches keep their position across seams and both views.
  float noiseCell(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  float moisture(vec2 p){
    vec2 cell=floor(p);
    vec2 t=fract(p);
    t=t*t*(3.-2.*t);
    return mix(mix(noiseCell(cell),noiseCell(cell+vec2(1.,0.)),t.x),
               mix(noiseCell(cell+vec2(0.,1.)),noiseCell(cell+1.),t.x),t.y);
  }
  // The thin lamp posts would fall between samples on the static scenery
  // map. Project their silhouettes down the local slope analytically.
  float postShade(vec2 lane,vec3 up){
    vec3 right=normalize(dFdx(trackPoint)*dFdy(lane.y)-dFdy(trackPoint)*dFdx(lane.y));
    float lateral=dot(lightDir,right);
    float along=dot(lightDir,cross(up,right));
    float across=max(abs(lateral),.001);
    float reach=((ringLength>0.?8.91:11.71)-sign(lateral)*lane.x)/across;
    float level=reach*dot(lightDir,up);
    float delta=mod(lane.y+22.+along*reach+.5*spacing,spacing)-.5*spacing;
    float penumbra=.055+.005*reach;
    float shade=1.-smoothstep(.0,.12+penumbra,abs(delta)*across);
    return shade*(1.-smoothstep(8.6,9.6,level))*smoothstep(0.,1.,level);
  }
  vec3 standingWater(vec3 base,vec3 beam,float grain,float grazing){
    vec4 projected=mirrorProjection*vec4(trackPoint,1.);
    vec2 st=projected.xy/max(.01,projected.w)*.5+.5;
    vec2 limit=min(st,1.-st);
    float edge=smoothstep(.0,.047,min(limit.x,limit.y));
    float puddle=moisture(trackPoint.xz*vec2(.55,.68));
    float depth=smoothstep(.1,.86,puddle+grain-.094);
    float rough=1.-depth*.72;
    float micro=clamp(grain-.104,-.098,.143);
    st+=vec2(.045*micro,.16*micro+.017*(puddle-.5))*rough;
    float width=.0016+.004*rough+.011*abs(micro);
    vec3 reflected=texture2D(mirrorImage,st).rgb*.5;
    reflected+=texture2D(mirrorImage,st+vec2(0.,width)).rgb*.25;
    reflected+=texture2D(mirrorImage,st-vec2(0.,width)).rgb*.25;
    float fresnel=.08+.56*grazing*grazing;
    float coverage=mix(.44,1.,depth)*reflectAmount*edge;
    vec3 damp=mix(base,reflected,fresnel*coverage);
    // A film of water picks up the projector beams and bright brake lights
    // even where coarse aggregate breaks up the rest of the reflection.
    float tail=max(0.,reflected.r-max(reflected.g,reflected.b)*1.6);
    return damp+beam*(.046+micro*.24)*wetness+vec3(.25,.013,.012)*tail*coverage;
  }
`

const surface = `
  vec3 delta=trackPoint-cameraPosition;
  vec3 ray=normalize(delta);
  #if defined(RACING_SURFACE) || defined(SCENERY) || defined(MAPPED_FINISH) || (defined(TRACK_LIGHT) && (defined(INFIELD) || defined(PAVEMENT)))
    vec3 face=normalize(cross(dFdx(trackPoint),dFdy(trackPoint)));
  #endif
  #ifdef RACING_SURFACE
    vec2 lane=vec2((vMapUv.x-.5)*15.6,vMapUv.y*31.2);
    #ifdef BEISHAN
      outgoingLight=lakeRoad(outgoingLight,lane,trackPoint.xz);
    #endif
    float flood=ringLength>0.?1.-smoothstep(70.,93.,min(lane.y,ringLength-lane.y)):1.;
    float grain=outgoingLight.g;
    float pools=.5+.5*cos((lane.y+22.)*6.2831853/spacing);
    float pool=flood*pools*pools*(.35+abs(lane.x)*.08);
    if(ice>.0){
      float tracks=abs(abs(abs(lane.x)-2.8)-.81);
      float rub=smoothstep(.03,.64,tracks+grain*.8);
      float edge=ringLength>0.?smoothstep(3.2,4.6,abs(lane.x)):smoothstep(3.6,7.6,abs(lane.x));
      float dust=.30*rub+.064+edge*.5+(grain-.1)*1.64;
      dust+=.125*(moisture(trackPoint.xz*.83)-.5);
      outgoingLight=mix(outgoingLight*.8,vec3(.66,.77,.89),clamp(dust,.01,.92));
    }
    outgoingLight*=1.-.51*wetness;
  #else
    float pool=.29;
    #ifdef INFIELD
      #ifdef BEISHAN
        // A rotated second sample breaks the long lawn repeat without
        // brightening the aggregate beneath junctions or melting snow.
        #ifdef LAKE_FULL
          #ifdef LAWN
            vec2 alt=vec2(vMapUv.y,-vMapUv.x)*1.67+vec2(.31,.17);
            outgoingLight=mix(outgoingLight,texture2D(map,alt).rgb*vColor.rgb,.46);
            vec2 broad=vMapUv*.61+vec2(.07,.43);
            outgoingLight=mix(outgoingLight,texture2D(map,broad).rgb*vColor.rgb,.24);
          #endif
          float lawnPatch=leafNoise(trackPoint.xz*.045)*.5+leafNoise(trackPoint.xz*.13+4.2)*.32+leafNoise(trackPoint.xz*.31+1.7)*.18;
          outgoingLight*=vec3(.97,.985,.925)*(.62+.62*lawnPatch);
        #else
          // The ground already carries a low frequency vertex tint.
          #ifdef LAWN
            vec2 alt=vec2(vMapUv.y,-vMapUv.x)*1.67+vec2(.31,.17);
            outgoingLight=mix(outgoingLight,texture2D(map,alt).rgb*vColor.rgb,.37);
          #endif
          outgoingLight*=vec3(.9,.91,.85);
        #endif
      #endif
      outgoingLight=mix(outgoingLight,vec3(.63,.74,.86)*(.76+outgoingLight.g*.76),ice);
    #endif
    #ifdef TREES
      outgoingLight=mix(outgoingLight,vec3(.52,.625,.762),ice*clamp(outgoingLight.g*1.4,.1,.78));
    #endif
  #endif
  vec3 sunlit=vec3(.99,1.,1.);
  vec3 sunset=vec3(.69,.423,.331)+vec3(.077,.109,.15)*pool;
  vec3 moonlit=vec3(.073,.104,.181)+vec3(.24,.345,.49)*pool;
  #if defined(SCENERY) || defined(MAPPED_FINISH)
    #ifdef MAPPED_FINISH
    if(finishType==TYPE_SCENERY || finishType==TYPE_ESTATE)
    #endif
    {
      float key=max(dot(face,lightDir),0.);
      sunlit*=.83+.27*key;
      sunset=vec3(.274,.278,.378)+vec3(1.24,.56,.19)*key;
    }
  #endif
  #if defined(BILLBOARD) || defined(MAPPED_FINISH)
    #ifdef MAPPED_FINISH
    if(finishType==TYPE_BILLBOARD)
    #endif
    {
      moonlit+=vec3(.147,.162,.18);
      sunset+=vec3(.041,.074,.105);
    }
  #endif
  #ifdef TREES
    sunset=vec3(.37,.284,.31)+vec3(1.32,.46,.068)*smoothstep(.03,.5,outgoingLight.g);
    #ifdef LAKE_FULL
      float leafMottle=leafNoise(trackPoint.xz*.31)*.55+leafNoise(trackPoint.xz*.9+2.1)*.45;
      outgoingLight*=.78+.38*leafMottle;
    #endif
  #endif
  float shadow=0.;
  #if defined(TRACK_LIGHT)
    float branch=localShade(trackPoint);
  #elif !defined(LAKE_COMPACT) && (defined(RACING_SURFACE) || defined(INFIELD) || defined(PAVEMENT) || defined(SCENERY) || defined(MAPPED_FINISH))
    if(canopyStrength>.0 && overcast<1.){
      vec3 sunCoord=(canopyProjection*vec4(trackPoint,1.)).xyz*.5+.5;
      if(all(greaterThan(sunCoord,vec3(0.))) && all(lessThan(sunCoord,vec3(1.)))) {
        shadow=canopyStrength*(1.-texture(canopyDepth,sunCoord));
      }
    }
  #endif
  #ifdef RACING_SURFACE
    shadow=max(shadow,.29*flood*postShade(lane,face)*(1.-afterDark));
  #endif
  vec3 shade=mix(sunlit,sunset,dusk)*(1.-shadow);
  #ifdef BEISHAN
    float branch=planeShade(trackPoint);
    // Cool skylight in the shadows, warmer on the exposed stone and leaves.
    shade*=mix(vec3(1.21,1.14,1.035),vec3(1.),dusk);
    #ifdef TREES
      shade*=mix(vec3(1.),vec3(.55,.64,.71),branch);
    #else
      shade*=mix(vec3(1.),vec3(.39,.467,.56),branch);
    #endif
  #endif
  shade=mix(shade,mix(vec3(.575,.674,.787),vec3(.384,.347,.429),dusk),overcast);
  shade=mix(shade,moonlit,afterDark);
  #ifdef TRACK_LIGHT
    ${trackMaterials}
  #endif
  vec2 lamps=carLights();
  vec3 beam=vec3(.935,.972,1.)*lamps.x*(.178+.31*dusk+.67*afterDark);
  #ifdef TRACK_LIGHT
    beam*=1.+.31*dusk+1.53*afterDark+.69*overcast;
  #endif
  #ifdef MAPPED_FINISH
    if (finishType==TYPE_CITY_FACADE) {
      // The window atlas is cooler than the masonry. Use that contrast
      // to catch the sky at grazing angles without a second scene pass.
      float pane = smoothstep(.032,.094,outgoingLight.b-outgoingLight.r);
      float grazing = 1.-clamp(abs(dot(face,ray)),0.,1.);
      vec3 skyGlass = mix(vec3(.45,.585,.675),vec3(.77,.39,.22),dusk);
      float skyBlend = pane*(.025+.22*grazing*grazing)*(1.-afterDark)*(1.-overcast*.8);
      outgoingLight = mix(outgoingLight,skyGlass,skyBlend);
      vec2 cell = floor(vMapUv*vec2(4.,3.));
      float litRoom = fract(52.982*fract(dot(cell,vec2(.06711,.00584))));
      vec3 glow = mix(vec3(.43,.69,.91),vec3(1.,.65,.28),step(.55,litRoom));
      glow *= pane*smoothstep(.33,.44,litRoom)*(afterDark*.89+dusk*.28);
      outgoingLight = outgoingLight*(shade+beam) + glow;
    } else if(finishType==TYPE_SHOP){
      float litShop=smoothstep(.028,.29,outgoingLight.r)*(.36*dusk+.84*afterDark);
      outgoingLight*=shade+beam+vec3(1.32,.94,.51)*litShop;
    } else if(finishType==TYPE_ESTATE){
      vec2 glass=fract(vMapUv*2.);
      float pane=step(.5,vMapUv.y)*step(.205,glass.x)*step(glass.x,.795)*step(.14,glass.y)*step(glass.y,.89);
      // A bay uses a single vertex tint. Keep the whole room lit together,
      // even where a diagonal facade crosses a world-space grid line.
      float room=fract(vColor.r*31.751);
      float warm=pane*smoothstep(.31,.75,room)*smoothstep(.008,.048,outgoingLight.g);
      outgoingLight=outgoingLight*(shade+beam)+vec3(.65,.341,.114)*warm*(afterDark+.36*dusk);
    } else {
      outgoingLight*=shade+beam;
    }
  #else
    outgoingLight*=shade+beam;
  #endif
  #ifdef RACING_SURFACE
    float grazing=1.-clamp(abs(dot(ray,face)),0.,1.);
    float facing=max(dot(reflect(ray,face),lightDir),0.);
    float shine=pow(facing,35.)+.71*pow(facing,195.);
    vec3 tint=mix(vec3(1.,.91,.74),vec3(1.,.47,.135),dusk);
    tint=mix(tint,vec3(.24,.4,.79),afterDark);
    float grainMask=clamp(.28+grain*5.,.3,1.25);
    #if defined(BEISHAN) || defined(TRACK_LIGHT)
      shine*=1.-branch;
    #endif
    #ifdef TRACK_LIGHT
      shine*=1.84+2.07*wetness;
      outgoingLight+=mix(vec3(.017,.026,.039),vec3(.027,.022,.024),dusk)*grazing*grazing*lit*(1.-afterDark);
    #endif
    outgoingLight+=tint*shine*(.053+.085*dusk)*grainMask*(1.-overcast)*(1.-2.*shadow);
    outgoingLight+=vec3(.014,.021,.035)*grazing*grazing*(1.-.42*afterDark);
    if(reflectAmount>.001) outgoingLight=standingWater(outgoingLight,beam,grain,grazing);
    outgoingLight+=vec3(1.,.012,.006)*lamps.y*grainMask*(.036+.164*wetness+.071*ice+.047*afterDark);
  #endif
  #ifdef BEISHAN
    float humidity=lakeVisit()*(1.-afterDark)*(1.-overcast*.8);
    vec3 air=mix(vec3(.551,.625,.657),vec3(.52,.283,.155),dusk);
    outgoingLight=mix(outgoingLight,air,humidity*(.101*smoothstep(18.,150.,length(delta))+.29*smoothstep(100.,650.,length(delta))));
  #endif
  #ifdef TRACK_LIGHT
    ${trackFinish}
  #else
  if(dusk>.0){
    float haze=smoothstep(9.,157.,length(delta))*pow(max(0.,dot(ray,lightDir)),13.);
    outgoingLight+=vec3(.194,.062,.021)*haze*(1.-.78*overcast);
  }
  #endif
`

export function illumination(
  scene: THREE.Scene,
  sky: ReturnType<typeof makeSky>,
  sun: THREE.DirectionalLight,
  ambient: THREE.HemisphereLight,
) {
  const scenery = sceneryShadow()
  const field = trackField()
  const horizons: ReturnType<typeof trackHorizon>[] = []
  const nearby = trackReflections(scene, sky)
  const avenue = avenueLighting()
  const u = {
    ...scenery.uniforms,
    afterDark: { value: 0 },
    dusk: sky.material.uniforms.dusk,
    lightDir: sky.material.uniforms.lightDir,
    overcast: { value: 0 },
    ice: { value: 0 },
    wetness: { value: 0 },
    spacing: { value: 46 },
    ringLength: { value: 0 },
    beams: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    beamSlope: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
    fixtures: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    lampCount: { value: 0 },
    mirrorProjection: { value: new THREE.Matrix4() },
    mirrorImage: { value: null as THREE.Texture | null },
    reflectAmount: { value: 0 },
  }
  const coat = carLighting(field, nearby, u)
  const spot = new THREE.SpotLight(0xe6efff, 0, 66, 0.34, 0.7, 1.64)
  scene.add(spot, spot.target)
  let lamps: ReturnType<typeof floodlights>
  let materials: Surfaces
  let cityShade = false
  let touchCity = false
  function bind(root: THREE.Group, circuit: Circuit, mat: Surfaces, compact: boolean, loop?: Loop) {
    materials = mat
    const canyon = circuit.theme === 'canyon'
    let lowland = !circuit.country ? 0 : circuit.country === '奥地利' ? 0.36 : 1
    if (circuit.theme === 'harbor') lowland = 1
    if (canyon) lowland = 0.67
    sky.material.uniforms.lowland.value = lowland
    sky.material.uniforms.canyon.value = Number(canyon)
    sky.material.uniforms.fjord.value = Number(circuit.theme === 'fjord')
    if (circuit.theme === 'fjord') sky.material.uniforms.polarNoise.value ??= auroraNoise()
    clear.setHex(
      canyon
        ? 0xdab392
        : circuit.series === 'city'
          ? 0xaabfc0
          : localLighting(circuit)
            ? 0xa0b9c3
            : 0xa3c5dc,
    )
    const city = circuit.series === 'city'
    const local = localLighting(circuit)
    scenery.bind(local ? new THREE.Group() : root, city, loop?.compact)
    field.bind(local ? root : undefined, mat, compact)
    nearby.bind(local ? root : undefined, mat, compact)
    cityShade = city
    touchCity = !!loop?.compact
    sky.material.uniforms.lakeSide.value = city ? (circuit.reversed ? -1 : 1) : 0
    for (const h of horizons) h.dispose()
    horizons.length = 0
    sky.material.uniforms.trackSide.value = local ? (circuit.reversed ? -1 : 1) : 0
    sky.material.uniforms.ridge.value = city ? lakeHorizon() : null
    if (local) horizon(circuit, 0, 0)
    sky.material.uniforms.lakePhoto.value = loop?.hills.map ?? null
    avenue.bind(root, city, loop?.asphalt.map, loop?.compact)
    lamps = floodlights(root, circuit, mat)
    u.spacing.value = lamps.spacing
    u.ringLength.value = circuit.series === 'ring' ? circuit.length : 0
    const bound = new Set<THREE.Material>()
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const m = obj.material
      if (
        !(m instanceof THREE.MeshBasicMaterial) ||
        bound.has(m) ||
        m === lamps.leds ||
        m.name === 'fjord-glow' ||
        m.name === 'city-glow' ||
        m === mat.shadow ||
        (!m.vertexColors && m.map !== mat.grass.map)
      )
        return
      bound.add(m)
      if (m.name === 'beishan-stone') avenue.uniforms.streetMaterials.value = m.map
      const kind =
        m.name === 'beishan-estate'
          ? 'ESTATE'
          : m.name === 'beishan-stone' ||
              m.name === 'beishan-expo' ||
              (m.name.startsWith('loop-') && !m.alphaTest && m.name !== 'loop-lawn')
            ? 'SCENERY'
            : m.name === 'city-facade'
              ? 'CITY_FACADE'
              : m.name === 'city-shops'
                ? 'SHOP'
                : m === mat.road
                  ? 'RACING_SURFACE'
                  : m === mat.paint || m === mat.finish || m.name === 'pavement-detail'
                    ? 'PAVEMENT'
                    : m.map === mat.grass.map || m === mat.gravel || m.name === 'loop-lawn'
                      ? 'INFIELD'
                      : m.alphaTest > 0
                        ? 'TREES'
                        : m.map && m !== mat.fence
                          ? 'BILLBOARD'
                          : 'SCENERY'
      // Pre-link the valley windows with the grid signage. The atlas has
      // both finishes and the village can first enter view at racing speed.
      const mapped = city || (local && (kind === 'CITY_FACADE' || kind === 'BILLBOARD'))
      const finish = mapped && m.map && !m.alphaTest && !m.transparent ? finishes.indexOf(kind) : -1
      const variant = finish >= 0 ? 'MAPPED_FINISH' : kind
      const lawn = (city || local) && m === mat.grass
      const detailed = city && !loop?.compact
      m.customProgramCacheKey = () =>
        city
          ? `LAKE_${lawn ? 'LAWN' : variant}${detailed ? '_FULL' : ''}`
          : local
            ? `LOCAL_${lawn ? 'LAWN' : variant}`
            : kind
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, u)
        if (local) Object.assign(shader.uniforms, field.uniforms)
        if (finish >= 0) shader.uniforms.finishType = { value: finish }
        if (city)
          Object.assign(shader.uniforms, avenue.uniforms, { lakeSide: sky.material.uniforms.lakeSide })
        shader.vertexShader =
          'varying vec3 trackPoint;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `vec4 worldPoint=vec4(transformed,1.);
            #ifdef USE_INSTANCING
              worldPoint=instanceMatrix*worldPoint;
            #endif
            trackPoint=(modelMatrix*worldPoint).xyz;
            #include <project_vertex>`,
          )
        shader.fragmentShader =
          `#define ${variant}
          ${lawn ? '#define LAWN' : ''}
          ${detailed ? '#define LAKE_FULL' : city ? '#define LAKE_COMPACT' : ''}
          ${city ? `#define BEISHAN\n${lakeArea}${avenueLight}${streetSurface}` : ''}
          ${lighting}
          ${local ? `#define TRACK_LIGHT\n${compact ? '#define TRACK_COMPACT' : ''}\n${trackShade}${exposure}${atmosphere}` : ''}
          #ifdef RACING_SURFACE
          uniform float reflectAmount;
          uniform mat4 mirrorProjection;
          uniform sampler2D mirrorImage;
          ${roadLight}
          #endif
        ` +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `${surface}\n#include <opaque_fragment>`,
          )
      }
    })
  }

  const clear = new THREE.Color(0xa3c5dc)
  const rain = new THREE.Color(0x8496a8)
  const snow = new THREE.Color(0xc3d4e4)
  const sunset = new THREE.Color(0xc08a7a)
  const eveningRain = new THREE.Color(0x836f76)
  const eveningSnow = new THREE.Color(0xad969a)
  const overcast = new THREE.Color(0xd3dff2)
  let fill = 1
  let lastSky = -1
  function update(race: Race, motion = true) {
    const s = race.sky
    sky.material.uniforms.polarTime.value = motion ? race.elapsed : 0
    const shade = s.snow ? 1 : s.rain
    u.afterDark.value = sky.material.uniforms.night.value = Number(s.night)
    u.dusk.value = Number(s.dusk)
    u.lightDir.value.copy(lightDirection(s, race.circuit))
    u.ice.value = sky.material.uniforms.snow.value = Number(s.snow)
    u.overcast.value = sky.material.uniforms.clouds.value = shade
    u.wetness.value = s.water
    const power = s.night ? 1 : s.dusk ? 0.32 + shade * 0.18 : shade * 0.17
    lamps.halos.visible = power > 0.01
    lamps.halos.material.uniforms.lampPower.value = power
    lamps.leds.color.setScalar(0.41 + Math.min(0.59, power * 1.77))
    materials.shadow.opacity = (s.dusk ? 0.27 : 0.37) * (s.night ? 0.08 : 1 - 0.81 * shade)
    const fog = scene.fog as THREE.FogExp2
    if (s.night) fog.color.setHex(s.snow ? 0x263951 : 0x111f36)
    else if (s.dusk) fog.color.copy(sunset).lerp(s.snow ? eveningSnow : eveningRain, shade)
    else fog.color.copy(clear).lerp(s.snow ? snow : rain, shade)
    const haze =
      race.circuit.series === 'city'
        ? s.night
          ? 0.00195
          : s.dusk
            ? 0.00156
            : 0.00118
        : s.night
          ? 0.0039
          : s.dusk
            ? 0.0043
            : 0.0035
    fog.density =
      (localLighting(race.circuit) ? (s.night ? 0.0037 : s.dusk ? 0.0038 : 0.00294) : haze) +
      0.0034 * shade +
      (s.snow ? 0.0013 : 0)
    ambient.color.setHex(s.night ? 0xb6d3ff : s.dusk ? 0xc6d5ff : 0xeaf6ff)
    ambient.groundColor.setHex(s.night ? 0x5a5776 : s.snow ? 0xc3d2e6 : s.dusk ? 0xc08e80 : 0x848395)
    fill = s.night ? 0.81 : s.dusk ? 1.12 : 1.21 + 0.17 * shade
    ambient.intensity = fill
    sun.color.setHex(s.night ? 0xc9dcff : s.dusk ? 0xffae64 : 0xfff4dc).lerp(overcast, shade * 0.72)
    sun.intensity = s.night ? 1.04 : s.dusk ? 1.89 * (1 - 0.88 * shade) : 2.56 * (1 - 0.72 * shade)
    scene.environmentIntensity = s.night ? 1.22 : s.dusk ? 1.13 : 1
    u.lampCount.value = 0
    spot.intensity = 0
    const key = probeKey(s)
    const changed = key !== lastSky
    lastSky = key
    return changed
  }

  function focus(race: Race, models: Visual[], player: number) {
    let n = 0
    for (const car of race.cars) {
      const g = models[car.id].group
      if ((!car.lights && !car.braking) || (!g.visible && car.id !== player)) continue
      const angle = g.rotation.y
      const formula = car.model === 'formula'
      u.fixtures.value[n].set(
        Number(car.lights),
        car.braking ? 1 : 0.28,
        formula ? 2.31 : car.spec.length * 0.5,
        formula ? 0 : 0.625,
      )
      // Project both beams onto the chassis plane. On a steep bank the
      // high side can rise above a horizontal cutoff within a single lane.
      normal.set(0, 1, 0).applyQuaternion(g.quaternion)
      u.beamSlope.value[n].set(g.position.y, -normal.x / normal.y, -normal.z / normal.y)
      u.beams.value[n++].set(g.position.x, g.position.z, -Math.sin(angle), -Math.cos(angle))
    }
    u.lampCount.value = n
    const g = models[player].group
    sun.target.position.copy(g.position)
    sun.position.copy(g.position).addScaledVector(u.lightDir.value, 20)
    normal.set(0, 1, 0).applyQuaternion(g.quaternion)
    origin.copy(g.position)
    spot.position.set(0, 0.62, -2.54).applyQuaternion(g.quaternion).add(g.position)
    spot.target.position.set(0, 0.43, -24).applyQuaternion(g.quaternion).add(g.position)
    const driver = race.cars[player]
    spot.intensity = driver.lights ? (race.sky.night ? 92 : race.sky.dusk ? 60 : 33) : 0
    // As each driver passes a fixture, lift the cool skylight on the paint
    // in step with the light pool on the road. No extra shadow-casting lights.
    const distance = driver.distance + driver.coast
    const phase = ((distance + 22) * Math.PI) / lamps.spacing
    const lap = u.ringLength.value
    const nearGrid = lap ? Math.abs(distance - lap * Math.round(distance / lap)) : 0
    const flood = 1 - THREE.MathUtils.smoothstep(nearGrid, 70, 93)
    ambient.intensity =
      fill + 0.43 * flood * lamps.halos.material.uniforms.lampPower.value * Math.cos(phase) ** 4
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
    const scale = touchCity
      ? Math.min(0.4, 478 / width, 263 / height)
      : Math.min(0.52, 725 / width, 410 / height)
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
  function capture(...args: Parameters<typeof scenery.capture>) {
    scenery.capture(...args)
    // Only a soft far-field contribution is needed under the moving map.
    if (cityShade) scenery.uniforms.canopyStrength.value *= 0.71
    avenue.invalidate()
    field.invalidate()
    nearby.invalidate()
  }
  function horizon(circuit: Circuit, distance: number, pane: number) {
    horizons[pane] ??= trackHorizon()
    const h = horizons[pane]
    sky.material.uniforms.ridge.value = h.texture
    sky.material.uniforms.ridgeMix.value = h.update(circuit, distance)
  }
  function localLight(
    renderer: THREE.WebGLRenderer,
    race: Race,
    point: THREE.Vector3,
    distance: number,
    pane: number,
  ) {
    const sky = race.sky
    horizon(race.circuit, distance, pane)
    field.capture(
      renderer,
      point,
      pane,
      lightDirection(sky, race.circuit),
      sky.night || sky.snow ? 0 : 1 - sky.rain,
    )
    u.lampCount.value = 0
    nearby.capture(renderer, race.circuit, distance, pane, sky.night ? 1.55 : sky.dusk ? 1.17 : 1.04)
  }
  return { bind, update, focus, reflect, clearReflection, capture, avenue, localLight, coat, field }
}
