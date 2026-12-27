import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CameraMode } from '../game/camera.ts'
import { clamp } from '../game/circuit.ts'
import type { Race } from '../game/race.ts'
import { ghostPose } from '../game/trial.ts'
import type { Visual } from './cars.ts'
import { rollWheels, suspension } from './wheels.ts'

// Flatten each rigid part into one buffer. Keep just positions, normals and
// the type of surface. Bodywork plus four spinning wheels cost ten draws.
function silhouette(part: THREE.Group, model: Visual) {
  part.updateWorldMatrix(true, true)
  const inverse = part.matrixWorld.clone().invert()
  const pieces: THREE.BufferGeometry[] = []
  part.traverseVisible((node) => {
    if (!(node instanceof THREE.Mesh) || node.parent === model.heads) return
    const input = node.geometry
    const shape = new THREE.BufferGeometry()
    for (const name of ['position', 'normal']) shape.setAttribute(name, input.getAttribute(name).clone())
    const n = shape.getAttribute('position').count
    const tags = new Uint8Array(n)
    if (node.material === model.light) tags.fill(2)
    else if (node.material.transparent || part !== model.frame || node.material.color?.g < 0.025)
      tags.fill(1)
    shape.setAttribute('surface', new THREE.BufferAttribute(tags, 1))
    shape.setIndex(input.index ?? Array.from({ length: n }, (_, i) => i))
    shape.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, node.matrixWorld))
    pieces.push(shape)
  })
  return mergeGeometries(pieces)
}

export function personalGhost(scene: THREE.Scene) {
  const root = new THREE.Group()
  const fade = { value: 0 }
  const stop = { value: 0 }
  // Write the nearest surface after the guiding arrows and draw only that
  // surface. Otherwise stacked windows and wheels obscure the road ahead.
  const surface = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.EqualDepth,
    uniforms: { fade, stop },
    vertexShader: `
      attribute float surface;
      varying float kind;
      varying vec3 n, eye;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;
        eye=-p.xyz;
        kind=surface;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying float kind;
      varying vec3 n, eye;
      uniform float fade, stop;
      void main() {
        vec3 norm=normalize(n);
        float edge=1.-min(1.,abs(dot(norm,normalize(eye))));
        float rim=edge*edge;
        float sky=clamp(.53+.47*norm.y,0.,1.);
        vec3 color=mix(vec3(.005,.15,.62),vec3(.05,.86,1.),sky);
        if(kind>.5) color*=.18;
        color=mix(color,vec3(.41,1.,1.),rim);
        float opacity=.43+.43*rim;
        if(kind>1.5) {
          color=mix(vec3(1.,.04,.14),vec3(1.,.57,.35),stop);
          opacity=.83;
        }
        gl_FragColor=vec4(color,opacity*fade);
        #include <colorspace_fragment>
      }`,
  })
  const depth = new THREE.ShaderMaterial({
    vertexShader: surface.vertexShader,
    fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
    colorWrite: false,
    transparent: true,
  })
  let source: Visual | undefined
  let wheels: THREE.Mesh[] = []
  root.visible = false
  scene.add(root)
  function build(model: Visual) {
    function pair(part: THREE.Group) {
      const shape = silhouette(part, model)
      const mask = new THREE.Mesh(shape, depth)
      const skin = new THREE.Mesh(shape, surface)
      mask.renderOrder = 4
      skin.renderOrder = 4.5
      mask.add(skin)
      if (part !== model.frame) mask.position.copy(part.position)
      return mask
    }
    wheels = model.wheels.map(pair)
    root.add(pair(model.frame), ...wheels)
    source = model
  }
  return {
    show(race: Race, model: Visual, mode: CameraMode, camera: THREE.Camera) {
      if (source && (source !== model || !race.trial)) {
        for (const part of root.children) if (part instanceof THREE.Mesh) part.geometry.dispose()
        root.clear()
        wheels = []
        source = undefined
      }
      const trial = race.trial
      // Prepare the mesh on the grid, including first-time drivers who
      // will acquire their first ghost without loading another race.
      if (trial?.visible && !source) build(model)
      if (!trial?.visible || race.phase !== 'racing') return
      const pose = ghostPose(trial, race.elapsed)
      if (!pose) return
      const car = race.cars[0]
      const gap = pose.distance - car.distance
      const separation = Math.hypot(gap, pose.offset - car.offset)
      if (separation < 2 || separation > 230) return
      fade.value = clamp((separation - 2) / 4, 0, 1) * clamp((230 - separation) / 65, 0, 1)
      stop.value = Number(pose.braking)
      const p = race.circuit.at(pose.distance, pose.offset)
      // When looking back a following ghost is in front of the lens.
      // Cull only the ghost on the camera side of our own car.
      if (mode === 'chase') {
        const at = model.group.position
        const eye = camera.position
        if ((eye.x - at.x) * (p.x - at.x) + (eye.z - at.z) * (p.z - at.z) > 0) return
      }
      const gt = car.model !== 'formula'
      const ride = suspension(race.circuit, pose.distance, pose.offset, gt)
      root.position.set(p.x, ride?.height ?? p.height, p.z)
      root.rotation.set(Math.atan(p.grade), -Math.atan2(p.tx, -p.tz), Math.atan(p.bank ?? 0), 'YXZ')
      root.rotateY(-pose.yaw)
      rollWheels(wheels, car, pose.rack, pose.distance, pose.distance, ride?.travel)
      root.visible = true
    },
    hide() {
      root.visible = false
    },
  }
}
