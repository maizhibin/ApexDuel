import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import type { Car, Race } from '../game/race.ts'
import { batch } from './graphics.ts'
import { glassDarkness, glassState, sweep } from './rain-state.ts'

export const wiperMount = { pivot: [0.214, -0.277, -1.224] as const, rake: 0.805 }

// The cabin and the bonnet camera see the same single central GT wiper.
// All lengths are metres in the blade's local plane, including the supports.
export function wiperArm(front = false) {
  const arm = new THREE.Group()
  const material = front
    ? new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
      })
    : new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        metalness: 0.29,
        roughness: 0.45,
      })
  const b = batch(material)
  const metal = '#35404c'
  const black = '#10151e'
  const rubber = '#080b10'
  b.beam([sweep.heel, 0, 0], [sweep.tip, 0, 0], 0.009, rubber)
  b.beam([0.216, 0.004, 0.005], [0.737, 0.004, 0.005], 0.003, metal)
  for (const side of [-1, 1]) {
    b.beam([0.473, 0.014, 0.01], [0.473 + side * 0.148, 0.009, 0.005], 0.007, black)
    for (const offset of [-0.074, 0.074]) {
      b.beam([0.473 + side * 0.148, 0.009, 0.005], [0.473 + side * 0.148 + offset, 0, 0], 0.004, metal)
    }
  }
  b.beam([0, 0, 0.015], [0.405, 0.026, 0.021], 0.013, black)
  b.beam([0.08, 0.005, 0.022], [0.405, 0.026, 0.028], 0.003, metal)
  b.beam([0.395, 0.026, 0.021], [0.473, 0.014, 0.014], 0.012, black)
  b.box([0.472, 0.012, 0.014], 0.031, 0.019, 0.014, '#212833')
  b.box([0.472, 0.012, 0.022], 0.006, 0.006, 0.002, '#657381')
  b.addTo(arm)
  for (const child of arm.children) {
    if (child instanceof THREE.Mesh) {
      if (!front) child.geometry.computeVertexNormals()
      child.renderOrder = 7
    }
  }
  return arm
}

const optics = `
  varying vec2 pane;
  uniform vec4 swipe; // phase, stroke duration, dwell, blade angle
  uniform float previousDwell;
  uniform vec4 runoff; // time, speed factor, flow displacement, crosswind
  uniform vec4 liquid; // coverage, tyre spray, darkness, relative width
  uniform vec4 arc; // starting and final angle, heel and tip radius

  vec3 cellHash(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
    h+=dot(h,h.yxz+33.33);
    return fract((h.xxy+h.yzz)*h.zyx);
  }

  // A dark underside, a narrow rim and two sky highlights give each bead
  // a lens shape without a framebuffer copy or a screen refraction pass.
  vec2 bead(vec2 uv,float age,float stream){
    uv.y+=fract(floor(uv.x)*.75487766);
    vec3 h=cellHash(floor(uv));
    vec2 p=fract(uv)-.5-(h.xy-.5)*vec2(.68,.48-.1*stream);
    float birth=fract(runoff.x*(.3+.34*h.z)+h.y*17.);
    float lift=smoothstep(.04,.41,runoff.y);
    p.y-=mix(-.06,.062,lift)*birth*birth;
    float alive=smoothstep(.0,.13,birth)*(1.-smoothstep(.79,1.,birth));
    alive*=smoothstep(.01,.17+.31*h.x,age-.105*h.z);
    float size=.036+.103*h.z*h.z;
    p.y*=mix(.96,1.26+.47*h.x,stream);
    vec2 q=p/size;
    q.x*=clamp(1.+q.y*mix(.13,-.13,lift)*stream,.75,1.25);
    float r=dot(q,q);
    float cover=1.-smoothstep(.42,1.1,r);
    vec2 sun=q-vec2(-.28,.36);
    float glint=1.-smoothstep(.01,.29,dot(sun,sun));
    float rim=smoothstep(.11,.58,r)*smoothstep(.06,.82,-q.y);
    float luminance=max(glint,.73*rim);
    float alpha=cover*(.38+.49*luminance);
    // Slender tails flow down a stationary pane. At speed the airflow
    // takes them up the glass and out towards its edges.
    float trail=mix(p.y,-p.y,lift);
    float thin=abs(q.x+.16*sin(trail*31.+h.x*6.));
    float streak=(1.-smoothstep(.02,.35,thin))*smoothstep(.0,size,trail);
    streak*=1.-smoothstep(.08,.24+.21*runoff.y,trail);
    streak*=stream*(.28+.72*h.z)*(1.-smoothstep(.39,.5,abs(fract(uv.y)-.5)));
    return vec2(alpha+.22*streak,luminance+.25*streak)*vec2(alive,1.);
  }

  vec4 wetGlass(){
    float radius=length(pane);
    float angle=atan(pane.y,pane.x);
    float swept=smoothstep(arc.z-.008,arc.z+.004,radius)*(1.-smoothstep(arc.w-.004,arc.w+.006,radius));
    float sector=smoothstep(arc.x-.01,arc.x+.014,angle)*(1.-smoothstep(arc.y-.014,arc.y+.01,angle));
    // Invert the same crank motion as the physical arm. The most recent
    // crossing may be on either the outward stroke or the return stroke.
    float t=clamp((angle-arc.x)/(arc.y-arc.x),0.,1.);
    float pass=acos(1.-2.*t)/6.2831853;
    float age=min(fract(swipe.x-pass),fract(swipe.x+pass))*swipe.y+swipe.z;
    if(swipe.x<pass) age+=previousDwell;
    float fresh=1.-smoothstep(.0,.39,age);
    age=mix(2.,age,swept*sector)*(1.+liquid.y*.68);
    vec2 glass=vec2(pane.x*liquid.w,pane.y);
    vec2 drift=vec2(glass.x+(runoff.w-.28*glass.x*runoff.y)*glass.y,glass.y-runoff.z);
    vec2 drop=bead(drift*vec2(26.,11.),age,1.);
    vec2 fine=bead(glass*vec2(53.,47.)+.33,age,0.);
    fine.x*=.64+.24*liquid.y;
    if(fine.x>drop.x) drop=fine;
    // A moving lip of water in front of the blade collects along the
    // outer edge. Only narrow, irregular streaks remain behind the rubber.
    float behind=radius*(swipe.w-angle)*(swipe.x<.5?1.:-1.);
    float wave=sin(radius*113.+swipe.w*4.)*.65+.35*sin(radius*309.);
    float push=(1.-smoothstep(.001,.006,abs(behind+.011+.003*wave)))*swept;
    float beadLine=.002*sin(angle*72.+.53*runoff.x);
    float edge=(1.-smoothstep(.0,.004,abs(radius-arc.w-.003-beadLine)))*sector;
    float tracks=.5+.32*sin(radius*684.+2.*wave)+.18*sin(radius*205.+angle);
    float polish=fresh*(.07+smoothstep(.55,1.,tracks))*swept*sector;
    float film=.36*push+.18*edge+.061*polish;
    float alpha=clamp((drop.x+film)*liquid.x,0.,.91);
    float shine=drop.x>film ? drop.y : .49+.4*tracks;
    vec3 tint=mix(vec3(.01,.026,.052),vec3(.91,.966,1.),shine);
    return vec4(tint*(1.-liquid.z*.52),alpha);
  }
`

export function glassWater(material: THREE.MeshBasicMaterial, front = false) {
  const swipe = { value: new THREE.Vector4() }
  const previousDwell = { value: 0 }
  const runoff = { value: new THREE.Vector4() }
  const liquid = { value: new THREE.Vector4(0, 0, 0, 1) }
  const arc = { value: new THREE.Vector4(sweep.start, sweep.end, sweep.heel, sweep.tip) }
  // The cockpit glass curves away from the motor. Project sight rays onto
  // the blade plane so the cleared sector follows its edge even at the tip.
  const glassCoords = front
    ? 'pane=position.xy;'
    : `
    vec3 motor=vec3(${wiperMount.pivot.join(',')});
    vec3 normal=vec3(0.,-sin(${wiperMount.rake}),cos(${wiperMount.rake}));
    vec3 hit=position*(dot(normal,motor)/dot(normal,position))-motor;
    pane=vec2(hit.x,hit.y/normal.z);
  `
  material.customProgramCacheKey = () => (front ? 'front-glass' : 'cockpit-glass')
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { swipe, previousDwell, runoff, liquid, arc })
    shader.vertexShader =
      'varying vec2 pane;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `${glassCoords}\n#include <project_vertex>`,
      )
    shader.fragmentShader =
      optics +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(liquid.x>.001) {
        vec4 wet=wetGlass();
        float base=diffuseColor.a*(1.-wet.a);
        diffuseColor.a=base+wet.a;
        outgoingLight=(outgoingLight*base+wet.rgb*wet.a)/max(.00001,diffuseColor.a);
      }
      #include <opaque_fragment>
    `,
      )
  }
  return function update(race: Race, car: Car, animate: boolean, width: number) {
    const s = glassState(race, car, animate)
    if (!s) {
      liquid.value.x = 0
      return sweep.start
    }
    swipe.value.set(s.phase, s.duration, s.dwell, s.angle)
    previousDwell.value = s.wait
    runoff.value.set(s.clock, s.air, s.travel, s.slip)
    liquid.value.set(s.coat, s.wake, glassDarkness(race), Math.max(0.28, width))
    return s.angle
  }
}

// A sloping near plane in front of the GT bonnet camera. Keep both glass
// and linkage in the forward pass, out of the rear feed and road reflection.
export function frontGlass(scene: THREE.Scene) {
  const mount = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    fog: false,
  })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5).translate(0, 0.5, 0), mat)
  plane.renderOrder = 6
  const arm = wiperArm(true)
  mount.add(plane, arm)
  mount.visible = false
  mount.matrixAutoUpdate = false
  scene.add(mount)
  const wipe = glassWater(mat, true)
  function show(race: Race, driver: Car, camera: THREE.PerspectiveCamera, animate: boolean) {
    const scale = clamp(camera.aspect / 1.73, 0.14, 1.28)
    const f = 2 / camera.projectionMatrix.elements[5]
    camera.updateMatrixWorld()
    // Keep the pivot just below the image and slope the upper glass back
    // towards the driver. Compensate for speed-dependent lens widening.
    mount.matrix
      .set(1.2 * scale * f, 0, 0, 0, 0, 1.14 * f, 0, -0.578 * f, 0, 0.34, 1, -1, 0, 0, 0, 1)
      .premultiply(camera.matrixWorld)
    mount.matrixWorldNeedsUpdate = true
    mount.visible = true
    arm.rotation.z = wipe(race, driver, animate, scale)
  }
  return { show, mount }
}
