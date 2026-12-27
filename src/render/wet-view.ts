import * as THREE from 'three'
import type { CameraMode } from '../game/camera.ts'
import { clamp } from '../game/circuit.ts'
import { driverPose } from '../game/city-drive.ts'
import type { Car, Race } from '../game/race.ts'
import { paintTexture, seeded } from './graphics.ts'
import { glassDarkness, hasWetGlass, tyreSpray } from './rain-state.ts'
import { frontGlass } from './wet-glass.ts'

// Two expanding plumes per rival. The spray rises behind the tyres and
// follows the local bend and gradient before dispersing. This supplements
// the original, longer-lived dust particles in effects.ts at close range.
function wheelMist(scene: THREE.Scene) {
  const maxRivals = 5
  const density = 12
  const vectors = () => ({ value: Array.from({ length: maxRivals }, () => new THREE.Vector4()) })
  const root = vectors()
  const tangent = vectors()
  const tail = vectors()
  const clock = { value: 0 }
  const tint = { value: new THREE.Color() }
  const noise = paintTexture(96, 96, (ctx) => {
    const random = seeded(2176)
    ctx.fillStyle = '#ffffff47'
    ctx.fillRect(0, 0, 96, 96)
    for (let i = 0; i < 470; i++) {
      const x = random() * 96,
        y = random() * 96,
        r = 1 + random() ** 3 * 13
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, r)
      cloud.addColorStop(0, '#ffffff88')
      cloud.addColorStop(1, '#ffffff00')
      ctx.fillStyle = cloud
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  })
  const material = new THREE.ShaderMaterial({
    uniforms: { root, tangent, tail, clock, tint, mist: { value: noise } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform vec4 root[${maxRivals}],tangent[${maxRivals}],tail[${maxRivals}];
      uniform float clock;
      varying vec2 uvMist;
      varying float alpha,red;
      void main(){
        int rival=gl_InstanceID/${2 * density};
        vec4 start=root[rival],dir=tangent[rival],end=tail[rival];
        float index=float(gl_InstanceID);
        float seed=fract(.618034*index);
        float side=mod(index,2.)*2.-1.;
        float sampleId=floor(index*.5);
        float t=fract(sampleId/${density}.+clock*1.88+side*.017+.024*seed);
        float spread=t*(.81+seed*.24);
        vec3 p=mix(start.xyz,end.xyz,t);
        // Correct the chord with the orientation at the actual rear axle.
        p+=t*(1.-t)*(dir.xyz-(end.xyz-start.xyz));
        vec2 right=normalize(vec2(dir.z,-dir.x));
        p.xz+=right*(side*(start.w+spread*.76)+spread*.43*sin(index*22.));
        p.y+=.17+spread*(.48+.75*seed);
        vec4 view=viewMatrix*vec4(p,1.);
        float fade=smoothstep(.91,3.5,-view.z);
        float size=min(.25+spread*(.91+1.53*seed),-.42*view.z);
        view.xy+=position.xy*vec2(1.23,.84)*size;
        uvMist=position.xy*vec2(side,1.);
        alpha=dir.w*fade*smoothstep(.0,.077,t)*(1.-smoothstep(.33,1.,t))*(.21+.14*seed);
        red=end.w*(1.-smoothstep(.08,.43,t));
        // A diffused quad close to the lens can cover the whole display
        // despite contributing nothing. Clip it before rasterisation.
        gl_Position=alpha<.001 ? vec4(2.,2.,2.,1.) : projectionMatrix*view;
      }
    `,
    fragmentShader: `
      uniform sampler2D mist;
      uniform vec3 tint;
      varying vec2 uvMist;
      varying float alpha,red;
      void main(){
        float density=texture2D(mist,uvMist*.5+.5).a;
        float falloff=1.-smoothstep(.0,1.,dot(uvMist,uvMist));
        vec3 colour=tint+vec3(.34,.008,.004)*red;
        gl_FragColor=vec4(colour,alpha*density*falloff);
        #include <colorspace_fragment>
      }
    `,
  })
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
  )
  geometry.setIndex([0, 1, 2, 1, 3, 2])
  // One transparent instance for the grid warm-up. Its weight is zero.
  geometry.instanceCount = 1
  tangent.value[0].set(0, 0, 1, 0)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.renderOrder = 2.5
  mesh.visible = false
  mesh.frustumCulled = false
  scene.add(mesh)
  function show(race: Race, driver: Car) {
    let count = 0
    for (const other of race.cars) {
      const amount = tyreSpray(race, driver, other)
      if (!amount || count >= maxRivals) continue
      const rear = other.spec.rear
      const length = clamp(other.speed * 0.22, 3, 12)
      const direction = Math.cos(other.yaw) < 0 ? -1 : 1
      const lateral = -Math.sin(other.yaw) * rear
      const along = (-rear - 0.31) * direction
      const from = driverPose(race.circuit, other, along, lateral)
      const to = driverPose(race.circuit, other, along - direction * length, lateral)
      root.value[count].set(from.x, from.height, from.z, other.spec.width * 0.5 - 0.16)
      const reach = -direction * length
      tangent.value[count].set(from.tx * reach, from.grade * reach, from.tz * reach, amount)
      tail.value[count].set(to.x, to.height, to.z, other.braking ? 1 : 0.14)
      count++
    }
    if (!count) return
    const level = 1 - glassDarkness(race) * (driver.lights ? 0.57 : 0.86)
    tint.value.setRGB(0.56, 0.67, 0.78).multiplyScalar(level)
    clock.value = race.elapsed
    geometry.instanceCount = count * density * 2
    mesh.visible = true
  }
  return { mesh, show }
}

export function wetView(scene: THREE.Scene) {
  let spray: ReturnType<typeof wheelMist> | undefined
  let glass: ReturnType<typeof frontGlass> | undefined
  // Prime late showers too. Compilation alone leaves the first draw to
  // upload buffers and textures while the driver is changing cameras.
  function prepare(renderer: THREE.WebGLRenderer, race: Race, animate: boolean) {
    if (race.rules.weather === 'clear') return
    const mist = !spray && animate && !race.sky.snow && race.cars.length > 1
    const driver = !glass && race.cars.find((car) => car.id < race.humans && car.model !== 'formula')
    if (!mist && !driver) return
    // The same lighting and output target must be used as in the race. A
    // short view into the sky skips distant scenery. The normal driver
    // passes reset the viewport and overwrite these four pixels immediately.
    const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 2)
    camera.position.y = 2
    camera.rotation.x = Math.PI / 2
    if (mist) {
      spray = wheelMist(scene)
      spray.mesh.visible = true
    }
    if (driver) {
      glass = frontGlass(scene)
      glass.show(race, driver, camera, false)
    }
    renderer.setViewport(0, 0, 2, 2)
    renderer.setScissor(0, 0, 2, 2)
    renderer.render(scene, camera)
    hide()
  }
  function show(
    race: Race,
    driver: Car,
    mode: CameraMode,
    camera: THREE.PerspectiveCamera,
    animate: boolean,
  ) {
    if (mode !== 'windshield' && mode !== 'cockpit') return
    if (race.elapsed > 0 && race.sky.water > 0.01 && race.cars.length > 1 && animate) {
      spray ??= wheelMist(scene)
      spray.show(race, driver)
    }
    if (mode === 'windshield' && hasWetGlass(race, driver)) {
      glass ??= frontGlass(scene)
      glass.show(race, driver, camera, animate)
    }
  }
  function hide() {
    if (spray) spray.mesh.visible = false
    if (glass) glass.mount.visible = false
  }
  return { prepare, show, hide }
}
