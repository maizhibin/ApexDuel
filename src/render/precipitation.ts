import * as THREE from 'three'
import type { Race } from '../game/race.ts'
import { seeded } from './graphics.ts'

// A periodic volume of falling drops in world coordinates. Only the visible
// copy of each drop moves to the next cell as a driver crosses its boundary.
export function precipitation(scene: THREE.Scene) {
  const count = 12600
  const random = seeded(90)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
  )
  geometry.setIndex([0, 1, 2, 1, 3, 2])
  const seeds = Float32Array.from({ length: count * 4 }, random)
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
  geometry.instanceCount = count
  const uniforms = {
    clock: { value: 0 },
    storm: { value: 0 },
    frozen: { value: 0 },
    velocity: { value: 0 },
    darkness: { value: 0 },
    ground: { value: new THREE.Vector4() },
    lamp: { value: new THREE.Vector4() },
  }
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute vec4 seed;
      varying vec2 coord;
      varying float alpha;
      uniform float clock,storm,frozen,velocity,darkness;
      uniform vec4 ground,lamp;
      void main() {
        coord=position.xy;
        vec3 size=vec3(46.,12.,46.);
        float flutter=sin(clock*(1.1+seed.w)+seed.x*70.)*frozen;
        float speed=mix(24.+seed.w*9.,1.4+seed.w*1.7,frozen);
        vec3 p=seed.xyz*size+vec3(clock*(1.+seed.y)+flutter,-clock*speed,.51*clock+flutter*.7);
        p=mod(p-cameraPosition+size*.5,size)-size*.5;
        vec3 world=p+cameraPosition;
        vec4 view=viewMatrix*vec4(world,1.);
        float dist=max(0.,-view.z);
        float nearFade=smoothstep(.95,3.1,dist);
        float clearance=dot(ground,vec4(world,1.));
        float amount=storm*nearFade*(1.-smoothstep(13.,22.,length(p)))*smoothstep(.0,.12,clearance);
        // Only particles passing through this driver's dipped beams catch
        // their light. The ground plane follows the car over hills.
        vec2 delta=world.xz-lamp.xy;
        float ahead=dot(delta,lamp.zw);
        float offAxis=abs(dot(delta,vec2(-lamp.w,lamp.z)));
        float lit=smoothstep(2.,4.,ahead)*(1.-smoothstep(.9,1.78,clearance));
        lit*=1.-smoothstep(.35,1.2+.24*max(0.,ahead),offAxis);
        amount*=1.-darkness*(.49-.83*lit);
        float width=mix(.006+seed.w*.006,.013+.043*seed.w*seed.w,frozen);
        float len=mix(.091+seed.w*.168,width,frozen);
        float wind=.061*len+velocity*mix(.0028,.00058,frozen)*(view.x/max(1.,dist));
        view.xy+=vec2(coord.x*max(width,dist*.00074)-coord.y*wind,coord.y*len);
        gl_Position=projectionMatrix*view;
        alpha=amount*(.34+seed.w*.66);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      varying float alpha;
      uniform float frozen,darkness;
      void main(){
        float r=dot(coord,coord);
        float fade=1.-smoothstep(.03,1.,r);
        vec3 bright=mix(vec3(.73,.876,1.),vec3(.97,.989,1.),frozen);
        bright=mix(bright,vec3(.71,.825,1.),darkness*.58);
        gl_FragColor=vec4(bright,alpha*fade*mix(.38,.96,frozen));
        #include <colorspace_fragment>
      }
    `,
  })
  const drops = new THREE.Mesh(geometry, material)
  drops.frustumCulled = false
  drops.visible = false
  drops.renderOrder = 5
  scene.add(drops)
  const up = new THREE.Vector3()
  function show(race: Race, index: number, focus: THREE.Group, animate: boolean) {
    const { snow, rain, night, dusk } = race.sky
    if (!snow && rain < 0.005) return
    drops.visible = true
    up.set(0, 1, 0).applyQuaternion(focus.quaternion)
    uniforms.ground.value.set(up.x, up.y, up.z, -up.dot(focus.position))
    uniforms.clock.value = animate ? weatherTime(race) : 0
    uniforms.storm.value = (snow ? 1 : rain) * (animate ? 1 : 0.48)
    uniforms.frozen.value = Number(snow)
    uniforms.darkness.value = night ? 1 : dusk ? 0.54 : 0
    const angle = focus.rotation.y
    const on = Number(race.cars[index].lights)
    uniforms.lamp.value.set(
      focus.position.x,
      focus.position.z,
      -Math.sin(angle) * on,
      -Math.cos(angle) * on,
    )
    uniforms.velocity.value = animate ? race.cars[index].speed : 0
  }
  return { show, drops }
}

export const weatherTime = (race: Race) => race.elapsed + 3 - race.countdown

// The blade and the drop mask use the same angle on the sloping GT glass.
// Compute time since the most recent outward or return pass analytically.
export function glassWater(material: THREE.MeshBasicMaterial) {
  const cycle = { value: 0 }
  const rain = { value: 0 }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { cycle, rain })
    shader.vertexShader =
      'varying vec2 pane;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        'pane=vec2(position.x-.214,(position.y+.277)/.693);\n#include <project_vertex>',
      )
    shader.fragmentShader =
      `
      varying vec2 pane;
      uniform float cycle,rain;
      float randomCell(vec2 p) {
        vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      vec2 bead(vec2 st,float age) {
        vec2 id=floor(st);
        float rnd=randomCell(id);
        float birth=fract(.58*cycle+rnd);
        vec2 off=vec2(randomCell(id+4.),randomCell(id+8.))-.5;
        vec2 p=fract(st)-.5-off*.57;
        float size=.035+.112*rnd*rnd;
        p.y=(p.y+.043*birth*birth)*.78;
        p/=size;
        float mask=1.-smoothstep(.49,1.,dot(p,p));
        float alive=smoothstep(.0,.12,birth)*(1.-smoothstep(.82,1.,birth));
        float fade=smoothstep(.0,.26,age-rnd*.28);
        float light=1.-smoothstep(.02,.23,dot(p-vec2(-.22,.36),p-vec2(-.22,.36)));
        return vec2(mask*alive*fade,light);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(rain>.001) {
        float angle=atan(pane.y,pane.x);
        float radius=length(pane);
        float pass=acos(clamp(1.-(angle-.26)/1.275,-1.,1.))/6.283185;
        float age=min(fract(cycle-pass),fract(cycle+pass));
        float cleaned=smoothstep(.14,.25,radius)*(1.-smoothstep(.705,.743,radius))
                         *smoothstep(.2,.29,angle)*(1.-smoothstep(2.79,2.84,angle));
        age=mix(1.,age,cleaned);
        vec2 water=bead(pane*27.,age);
        vec2 small=bead(pane*55.+.22,age);
        float wet=max(water.x,small.x*.71)*rain;
        float shine=water.x>small.x*.71 ? water.y : small.y;
        outgoingLight=mix(outgoingLight, mix(vec3(.032,.054,.076),vec3(.95,.986,1.),shine),smoothstep(.0,.52,wet));
        diffuseColor.a=max(diffuseColor.a,wet*(.41+.48*shine));
      }
      #include <opaque_fragment>
    `,
      )
  }
  return (race: Race, motion: number) => {
    const sky = race.sky
    cycle.value = weatherTime(race) * motion * (sky.snow ? 0.46 : 0.89)
    rain.value = sky.snow ? 0.53 : sky.rain
    const activity = Math.min(1, rain.value * 3) * motion
    return 0.26 + activity * 1.275 * (1 - Math.cos(2 * Math.PI * cycle.value))
  }
}
