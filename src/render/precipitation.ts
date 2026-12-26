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
