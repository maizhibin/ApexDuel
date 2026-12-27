import * as THREE from 'three'
import type { Sample } from '../game/circuit.ts'
import type { Conditions } from '../game/setup.ts'
import type { FlagFabric } from './flags.ts'
import { seeded, type XYZ } from './graphics.ts'
import { place } from './road.ts'

// Local +X follows the row. Spectators look down the steps towards -Z.
export const terrace = { bay: 9, rows: 12, tread: 1.05, rise: 0.55, edge: 15.1, floor: 2.72 }
const { bay, rows, tread, rise, edge, floor } = terrace
const centre = edge + (tread * rows) / 2
const balcony = 6.6
const shirt = 0,
  skin = 1,
  hair = 2,
  pants = 3,
  white = 4,
  stripe = 6,
  brim = 7,
  eye = 8,
  mouth = 9,
  flag = 10
const poses = ['seated', 'cheering', 'waving'] as const
type Pose = (typeof poses)[number] | 'watching'

// Each pose is modelled once, in three levels of detail. Even at long range
// the bodies have depth and the heads and flags stand clear of the bleachers.
function figure(pose: Pose, detail: number) {
  const near = detail === 0,
    far = detail === 2
  const seated = pose === 'seated',
    waving = pose === 'waving'
  const lift = seated ? -0.41 : 0
  const xyz: number[] = [],
    parts: number[] = [],
    indices: number[] = []
  function vertex([x, y, z]: XYZ, colour: number, shade: number, arm = 0, cloth = 0) {
    xyz.push(x, y, z)
    parts.push(colour, shade, arm, cloth)
  }
  function connect(start: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = start + i,
        b = start + ((i + 1) % n)
      indices.push(a, b, b + n, a, b + n, a + n)
    }
  }
  function cap(start: number, n: number) {
    for (let i = 1; i < n - 1; i++) indices.push(start, start + i, start + i + 1)
  }
  // Rings from chin to crown or waist to shoulders. Bake skylight and
  // occlusion at the collar and hem into the vertices, as on the pit wall.
  function profile(
    colour: number,
    n: number,
    rings: [y: number, width: number, depth: number, z: number, light: number][],
  ) {
    for (const [r, [y, w, d, z, light]] of rings.entries()) {
      for (let i = 0; i < n; i++) {
        const angle = ((i + 0.5) * Math.PI * 2) / n
        const x = Math.sin(angle),
          a = Math.cos(angle)
        const lock = colour === hair && r === 0 ? 1 : 0
        vertex([w * x, y + lift, z - d * a], colour, light * (0.73 + 0.24 * a - 0.19 * x), 0, lock)
      }
      if (r) connect(xyz.length / 3 - 2 * n, n)
    }
    cap(xyz.length / 3 - n, n)
  }
  function limb(from: XYZ, to: XYZ, width: number, end: number, colour: number, arm = 0) {
    const direction = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).normalize()
    const side = new THREE.Vector3(1, 0, 0).cross(direction).normalize()
    const across = new THREE.Vector3().crossVectors(direction, side)
    for (const point of [from, to]) {
      const radius = point === from ? width : end
      for (let j = 0; j < 4; j++) {
        const p = new THREE.Vector3(...point)
          .addScaledVector(side, j < 2 ? -radius : radius)
          .addScaledVector(across, j === 1 || j === 2 ? -radius : radius)
        vertex(p.toArray(), colour, [1, 0.72, 0.43, 0.67][j], arm)
      }
    }
    connect(xyz.length / 3 - 8, 4)
    cap(xyz.length / 3 - 4, 4)
  }
  if (near) {
    profile(shirt, 7, [
      [seated ? 0.945 : 0.845, 0.21, 0.18, 0, 0.43],
      [1.24, 0.21, 0.15, -0.03, 1.02],
      [1.38, 0.213, 0.14, -0.03, 1.05],
      [1.46, 0.1, 0.092, -0.04, 0.85],
    ])
    profile(skin, 6, [
      [1.44, 0.066, 0.074, -0.04, 0.58],
      [1.53, 0.068, 0.082, -0.06, 0.82],
    ])
    profile(skin, 8, [
      [1.49, 0.065, 0.095, -0.08, 0.62],
      [1.57, 0.103, 0.121, -0.075, 1.08],
      [1.678, 0.101, 0.114, -0.06, 1],
    ])
    profile(hair, 8, [
      [1.655, 0.117, 0.133, -0.058, 0.76],
      [1.727, 0.114, 0.131, -0.051, 0.88],
      [1.78, 0.068, 0.083, -0.048, 1.16],
    ])
    // Fitted details, including the curved band of the team jersey.
    function patch(a: XYZ, b: XYZ, c: XYZ, d: XYZ, colour: number) {
      const i = xyz.length / 3
      for (const [x, y, z] of [a, b, c, d]) vertex([x, y + lift, z], colour, 0.9, 0, 1.62 + lift)
      indices.push(i, i + 1, i + 2, i + 2, i + 3, i)
    }
    patch(
      [-0.09, 1.668, -0.225],
      [0.09, 1.668, -0.225],
      [0.103, 1.69, -0.111],
      [-0.103, 1.69, -0.111],
      brim,
    )
    for (const s of [-1, 1]) {
      patch(
        [s * 0.01, 1.601, -0.197],
        [s * 0.071, 1.601, -0.184],
        [s * 0.078, 1.64, -0.183],
        [s * 0.007, 1.64, -0.197],
        eye,
      )
      patch(
        [0, 1.52, -0.191],
        [s * 0.033, 1.529, -0.189],
        [s * 0.033, 1.537, -0.189],
        [0, 1.533, -0.191],
        mouth,
      )
      patch(
        [s * 0.089, 1.24, -0.17],
        [s * 0.183, 1.24, -0.102],
        [s * 0.183, 1.282, -0.102],
        [s * 0.089, 1.282, -0.17],
        stripe,
      )
    }
    patch([-0.09, 1.24, -0.17], [0.09, 1.24, -0.17], [0.09, 1.282, -0.17], [-0.09, 1.282, -0.17], stripe)
    patch([-0.02, 1.575, -0.186], [0, 1.566, -0.211], [0.02, 1.575, -0.186], [0, 1.608, -0.186], skin)
  } else {
    if (!far)
      profile(pants, 3, [
        [0.054 - lift, 0.202, 0.18, seated ? -0.3 : 0, 0.39],
        [0.92, 0.234, 0.3, seated ? -0.22 : 0, 0.61],
      ])
    profile(shirt, far ? 3 : 5, [
      [seated ? 0.885 : 0.77, 0.222, 0.192, 0, 0.46],
      [1.426, 0.275, 0.18, -0.033, 0.97],
    ])
    profile(skin, far ? 3 : 4, [
      [1.437, 0.115, 0.14, -0.064, 0.7],
      [1.69, 0.139, 0.151, -0.064, 0.86],
    ])
    if (!far)
      profile(hair, 4, [
        [1.65, 0.154, 0.157, -0.063, 0.65],
        [1.77, 0.109, 0.128, -0.056, 1.05],
      ])
  }
  for (const sign of [-1, 1]) {
    if (near) {
      const knee: XYZ = [0.116 * sign, 0.461, seated ? -0.36 : -0.018]
      const foot: XYZ = [0.116 * sign, 0.068, seated ? -0.378 : 0.012]
      limb([0.085 * sign, 0.903 + lift, 0], knee, 0.078, 0.078, pants)
      limb(knee, foot, 0.076, 0.053, pants)
      limb(foot, [foot[0], 0.061, foot[2] - 0.18], 0.061, 0.056, white)
    }
    const shoulder: XYZ = [sign * 0.193, 1.365 + lift, -0.032]
    if (seated || pose === 'watching' || (waving && sign === -1)) {
      if (far) continue
      const elbow: XYZ = [sign * 0.23, 1.078 + lift, -0.094]
      if (!near) {
        limb(elbow, [sign * 0.088, 0.969 + lift, -0.331], 0.057, 0.049, skin)
        continue
      }
      limb(shoulder, elbow, 0.072, 0.062, shirt)
      limb(elbow, [sign * 0.126, 0.964 + lift, -0.355], 0.052, 0.042, skin)
      limb(
        [sign * 0.126, 0.964 + lift, -0.355],
        [sign * 0.075, 0.929 + lift, -0.416],
        0.042,
        0.049,
        skin,
      )
    } else if (!far) {
      const elbow: XYZ = [sign * 0.292, 1.612, -0.115]
      if (near) {
        limb(shoulder, elbow, 0.079, 0.065, shirt, sign)
        limb(elbow, [sign * 0.28, 1.914, -0.168], 0.056, 0.035, skin, sign)
        limb([sign * 0.28, 1.887, -0.168], [sign * 0.28, 1.999, -0.169], 0.041, 0.056, skin, sign)
      } else limb(shoulder, [sign * 0.28, 1.977, -0.168], 0.068, 0.05, skin, sign)
    }
  }
  if (waving) {
    if (far) limb([0.246, 1.36, -0.06], [0.28, 2.728, -0.169], 0.036, 0.021, white, 1)
    else limb([0.28, 1.834, -0.169], [0.28, 2.728, -0.169], 0.014, 0.012, white, 1)
    const folds = near ? 6 : 3
    for (let j = 0; j <= folds; j++) {
      const u = j / folds
      for (const v of [0, 1])
        vertex(
          [0.28 + 0.81 * u, 2.7 - 0.48 * v - 0.055 * u, -0.169 + 0.075 * Math.sin(7 * u)],
          flag + v,
          1 + 0.14 * Math.sin(8 * u),
          1,
          u,
        )
      if (j > 0) {
        const k = xyz.length / 3 - 4
        indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      }
    }
  }
  const model = new THREE.BufferGeometry()
  model.setIndex(indices)
  model.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  model.setAttribute('part', new THREE.Float32BufferAttribute(parts, 4))
  return model
}

type HomeColours = Pick<FlagFabric, 'aspect' | 'primary'> & { texture: THREE.Texture }
type Bank = { distance: number; rows: number; groundAt: (x: number, z: number) => number }
function crowdMaterial(host?: HomeColours) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      elapsed: { value: 0 },
      daylight: { value: new THREE.Color() },
      flagImage: { value: host?.texture ?? null },
      flagHeight: { value: host ? 0.81 / host.aspect : 0.48 },
    },
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float elapsed, flagHeight;
      uniform vec3 daylight;
      attribute vec4 part, seat, action, team;
      attribute vec3 jersey, face, hat;
      varying vec3 shade, pennant;
      void main(){
        vec3 p=position;
        float phase=elapsed*action.y+action.x;
        float wave=sin(phase);
        float style=action.w, role=part.x;
        if(role==${brim}. && style>.43) p.xz=vec2(0.,-.1);
        if(role==${hair}. && style>.43 && part.w>.5) {
          float back=smoothstep(-.145,.01,p.z);
          p.y-=back*(.112+smoothstep(.73,.98,style)*.241);
          p.x*=1.+back*.2;
        }
        if(role==${eye}. && action.x>2.) {
          p.x=mix(.044*sign(p.x),p.x,.38);
          p.y=mix(part.w,p.y,.54);
          p.z=-.188;
        }
        pennant=vec3(0.,0.,-1.);
        if(role>=${flag}.){
          float v=role-${flag}.;
          p.y+=(.48-flagHeight)*v*team.a;
          pennant=vec3(part.w,1.-v,team.a);
        }
        // Vary the timing, direction and amplitude of the cheering. Rotate
        // the hand, flagpole and pennant together about the same shoulder.
        if(part.z!=0.){
          vec2 shoulder=vec2(.193*part.z,1.365);
          float a=(.16+.09*style)*wave+.064*part.z*sin(phase*1.7);
          float c=cos(a), s=sin(a);
          p.xy=shoulder+mat2(c,s,-s,c)*(p.xy-shoulder);
          if(part.z<0. && style>.59){
            float tilt=.66+.41*sin(phase*.86);
            vec2 h=vec2(1.365,-.032);
            p.yz=h+mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*(p.yz-h);
          }
          p.z+=.094*part.w*sin(2.35*phase-7.*part.w);
        }
        float sway=smoothstep(.52,1.65,p.y);
        p.x+=sway*.042*sin(.49*phase);
        p.y+=sway*(.02+.021*style)*wave;
        p.z+=sway*.04*cos(phase*.73);
        p.x*=.89+.2*style;
        if(action.x>3.14) p.x=-p.x;
        float c=cos(action.z), s=sin(action.z);
        p.xz=mat2(c,s,-s,c)*p.xz;
        p*=seat.w;
        p+=seat.xyz;
        vec3 colour=jersey;
        if(role==${skin}.) colour=face;
        if(role==${hair}. || role==${brim}.) colour=hat;
        if(role==${pants}.) colour=vec3(.019,.033,.074);
        if(role==${white}.) colour=vec3(.94,.96,1.);
        if(role>=${flag}.) colour=mix(team.rgb,vec3(1.),team.a);
        if(role==${stripe}.) colour=style<.42?jersey:style<.72?team.rgb:vec3(.91,.92,.94);
        if(role==${eye}.) colour=vec3(.013,.019,.036);
        if(role==${mouth}.) colour=face*vec3(.36,.17,.18);
        shade=colour*part.y*daylight*(.78-.032*p.z);
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform sampler2D flagImage;
      uniform vec3 daylight;
      varying vec3 shade, pennant;
      void main(){
        vec3 hue=shade;
        if(pennant.z>.5) hue*=texture2D(flagImage,pennant.xy).rgb;
        else if(pennant.z>=0. && abs(pennant.y-.29)<.084) hue=daylight*.84;
        gl_FragColor=vec4(hue,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
}

const kits = [
  0xff303b, 0xffffff, 0x188af5, 0x111e36, 0xf8f6eb, 0xffcd1a, 0x1fc2af, 0xea263a, 0x408ad6, 0xff6420,
  0x263a58, 0xeaebef,
]
const skinTones = [0x9b674d, 0xe9ad88, 0xffc996, 0xc48e65, 0xffd0b2]
const hairTones = [0x221e22, 0x503528, 0x32201f, 0xc49662, 0x322529]
const colours = [0xff243c, 0x0879fe, 0xffc600, 0x0dd3be, 0xff5321]
const stride = 21

// One GPU buffer per group of like poses. All levels of detail share its
// positions, colours and wave phases, including in a second driver's view.
function instances(values: number[]) {
  const src = new THREE.InstancedInterleavedBuffer(new Float32Array(values), stride)
  return {
    seat: new THREE.InterleavedBufferAttribute(src, 4, 0),
    action: new THREE.InterleavedBufferAttribute(src, 4, 4),
    jersey: new THREE.InterleavedBufferAttribute(src, 3, 8),
    face: new THREE.InterleavedBufferAttribute(src, 3, 11),
    hat: new THREE.InterleavedBufferAttribute(src, 3, 14),
    team: new THREE.InterleavedBufferAttribute(src, 4, 17),
  }
}

export function spectators(parent: THREE.Group, host?: HomeColours) {
  const material = crowdMaterial(host)
  const models = poses.map((pose) => [0, 1, 2].map((detail) => figure(pose, detail)))
  let standing: THREE.BufferGeometry[] | undefined
  const rand = seeded(497)
  const pick = (palette: number[]) => palette[Math.floor(rand() * palette.length)]
  const rgb = new THREE.Color()
  const home = host ? new THREE.Color(host.primary).getHex() : undefined
  function fill(pt: Sample, side: number, bays: number, bank?: Bank) {
    for (let i = 0; i < bays; i += 2) {
      const count = Math.min(bays - i, 2)
      const block = new THREE.LOD()
      const along = (i + count * 0.5 - bays * 0.5) * bay
      block.position.fromArray(place(pt, side * (bank?.distance ?? centre), balcony, along))
      if (bank) block.position.y = bank.groundAt(block.position.x, block.position.z) + 1.3
      block.rotation.y = Math.atan2(-pt.tz * side, pt.tx * side)
      const people: number[][] = [[], [], []]
      for (let b = 0; b < count; b++) {
        const team = home !== undefined && rand() < 0.53 ? home : pick(colours)
        for (let row = 0; row < (bank?.rows ?? rows); row++) {
          for (let seat = 0; seat < 11; seat++) {
            if (rand() < (bank ? 0.34 : 0.09)) continue
            const x = side * ((b + 0.5 - count * 0.5) * bay + (seat - 5) * 0.7 + (rand() - 0.5) * 0.09)
            const choice = rand()
            const pose = choice < 0.071 ? 2 : choice < (bank ? 0.38 : 0.275) ? 1 : 0
            let y = floor + row * rise - balcony
            let z = edge + row * tread + (pose === 0 ? 0.725 : 0.327) - centre + (rand() - 0.5) * 0.072
            if (bank) {
              // The bank slopes both along and across the road. Ground each
              // standing fan separately in the same space as the LOD block.
              z = row - (bank.rows - 1) / 2 + (rand() - 0.5) * 0.43
              const [wx, , wz] = place(pt, side * (bank.distance + z), 0, along + side * x)
              y = bank.groundAt(wx, wz) - block.position.y - 0.035
            }
            const fan = people[pose]
            const style = rand()
            fan.push(
              x,
              y,
              z,
              0.91 + rand() * 0.154,
              rand() * 6.283,
              2.6 + rand() * 3.15,
              (rand() - 0.55) * 0.54,
              style,
            )
            const top = rand() < 0.24 ? team : pick(kits)
            const hat = style < 0.43 ? top : pick(hairTones)
            const visiting = rand() < 0.65 ? team : pick(colours)
            const local = home !== undefined && rand() < 0.68
            for (const hue of [top, pick(skinTones), hat, local ? home : visiting])
              fan.push(...rgb.setHex(hue).toArray())
            fan.push(Number(local))
          }
        }
      }
      for (const range of [0, 27, 67]) block.addLevel(new THREE.Group(), range)
      block.addLevel(new THREE.Group(), 280)
      const sphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(0.5 * bay * count + 1, 6.8, 5.4))
      for (const [pose, values] of people.entries()) {
        if (!values.length) continue
        const attrs = instances(values)
        let templates = models[pose]
        if (bank && pose === 0) {
          standing ??= [0, 1, 2].map((level) => figure('watching', level))
          templates = standing
        }
        for (const [detail, template] of templates.entries()) {
          const geo = new THREE.InstancedBufferGeometry()
          geo.setIndex(template.index)
          for (const [k, v] of Object.entries({ ...template.attributes, ...attrs }))
            geo.setAttribute(k, v)
          geo.instanceCount = values.length / stride
          geo.boundingSphere = sphere
          block.levels[detail].object.add(new THREE.Mesh(geo, material))
        }
      }
      block.traverse((part) => {
        part.updateMatrix()
        part.matrixAutoUpdate = false
      })
      parent.add(block)
    }
  }
  function update(elapsed: number, motion: boolean, sky: Conditions) {
    material.uniforms.elapsed.value = motion ? elapsed : 0
    const light = material.uniforms.daylight.value as THREE.Color
    const shade = sky.snow ? 1 : sky.rain
    if (sky.night) light.setRGB(0.215, 0.288, 0.417)
    else if (sky.dusk) light.setRGB(0.74 - 0.29 * shade, 0.49 - 0.08 * shade, 0.34 + 0.14 * shade)
    else light.setRGB(1 - 0.45 * shade, 1 - 0.345 * shade, 1 - 0.22 * shade)
  }
  return { fill, update }
}
