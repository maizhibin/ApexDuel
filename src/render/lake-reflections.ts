import * as THREE from 'three'
import type { Race } from '../game/race.ts'
import { waterLevel } from './west-lake-boats.ts'

// Reproject a sparse copy of the actual waterside geometry onto the water
// plane. The normal depth buffer masks the islands, bridges and both banks.
// One batch for both eyes, without another scene render or camera-sized map.
const sites = new Set([
  '集贤亭',
  '夕影亭',
  '云水光中',
  '断桥残雪',
  '平湖秋月',
  '断桥',
  '西泠桥',
  '锦带桥',
  '手划船',
  '雷峰塔',
  '保俶塔',
  '白堤',
  '苏堤',
  '三潭印月',
])

export function lakeSilhouettes(root: THREE.Group, compact: boolean) {
  const positions: number[] = []
  const tones: number[] = []
  const indices: number[] = []
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    d = new THREE.Vector3()
  const tint = new THREE.Color()
  for (const lod of root.children) {
    if (!(lod instanceof THREE.LOD) || !sites.has(lod.name)) continue
    const boat = lod.name === '手划船'
    const last = lod.levels.length - 1
    const limit = lod.levels[last].distance
    const level = lod.levels[last - 1].object
    lod.updateMatrix()
    // The site batches emit four vertices per face. Ignore small trim,
    // lamps and alpha-cut leaf planes in the soft, broken reflection.
    const causeway = lod.name === '白堤' || lod.name === '苏堤'
    const tower = lod.name.endsWith('塔')
    const size = boat ? 0.22 : tower ? 6 : causeway ? 4 : lod.name.endsWith('桥') ? 1.3 : 0.74
    const minArea = compact ? size * 1.55 : size
    for (const part of level.children) {
      if (!(part instanceof THREE.Mesh)) continue
      const foliage = part.material.alphaTest > 0
      if (foliage && !causeway) continue
      const p = part.geometry.getAttribute('position'),
        colors = part.geometry.getAttribute('color')
      for (let i = 0; i + 3 < p.count; i += 4) {
        a.fromBufferAttribute(p, i)
        b.fromBufferAttribute(p, i + 1)
        c.fromBufferAttribute(p, i + 2)
        d.fromBufferAttribute(p, i + 3)
        if (Math.max(a.y, b.y, c.y, d.y) < waterLevel + 0.035) continue
        if (foliage && (i % (compact ? 16 : 8) || c.y - a.y < 4)) continue
        if (c.sub(a).cross(d.sub(b)).lengthSq() < 4 * minArea * minArea) continue
        const j = positions.length / 3
        // Taper the tip of each reflected crown. Crossed alpha planes
        // would otherwise leave a row of square green ends on the water.
        const midX = foliage ? (p.getX(i) + p.getX(i + 1)) * 0.5 : 0
        const midZ = foliage ? (p.getZ(i) + p.getZ(i + 1)) * 0.5 : 0
        for (let k = i; k < i + 4; k++) {
          a.fromBufferAttribute(p, k)
          if (foliage && k > i + 1) {
            a.x = 0.48 * a.x + 0.52 * midX
            a.z = 0.48 * a.z + 0.52 * midZ
          }
          a.applyMatrix4(lod.matrix)
          positions.push(a.x, Math.max(a.y, waterLevel), a.z)
          tint.fromBufferAttribute(colors, k)
          if (foliage) tint.setRGB(0.05, 0.129, 0.053)
          tones.push(tint.r, tint.g, tint.b, limit)
        }
        indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
      }
    }
  }
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  mesh.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 4))
  mesh.setIndex(indices)
  return mesh
}

export function lakeReflections(root: THREE.Group, compact: boolean) {
  const time = { value: 0 }
  const sky = { value: new THREE.Vector3() }
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: time, sky },
    side: THREE.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 tone;
      varying vec2 water;
      varying vec4 shade;
      uniform float clock;
      void main(){
        const float level=${waterLevel};
        vec3 p=(modelMatrix*vec4(position,1.)).xyz;
        float d=distance(p.xz,cameraPosition.xz);
        float fade=1.-smoothstep(.68*tone.w,tone.w,d);
        if(cameraPosition.y<level+.2){
          shade=vec4(0.);
          water=vec2(0.);
          gl_Position=vec4(0.,0.,2.,1.);
          return;
        }
        p.y=2.*level-p.y;
        float f=(cameraPosition.y-level-.044)/(cameraPosition.y-p.y);
        vec3 meet=mix(cameraPosition,p,f);
        float ripple=sin(dot(meet.xz,vec2(1.41,4.72))+clock*1.86);
        meet.xz+=vec2(.085,.067)*ripple*(1.-f);
        water=meet.xz;
        shade=vec4(tone.xyz,fade);
        gl_Position=projectionMatrix*viewMatrix*vec4(meet,1.);
      }
    `,
    fragmentShader: `
      varying vec2 water;
      varying vec4 shade;
      uniform vec3 sky;
      uniform float clock;
      void main(){
        float w=sin(29.2*water.y+6.8*water.x+2.24*clock)+sin(5.6*water.x-12.8*water.y-1.79*clock);
        float fade=smoothstep(-.89,.84,w);
        vec3 tint=mix(vec3(.038,.094,.089),shade.rgb,.32);
        tint*=mix(vec3(1.),vec3(1.,.61,.33),sky.y);
        tint=mix(tint,.12*tint+vec3(.48,.18,.06)*shade.r*shade.g,sky.x);
        gl_FragColor=vec4(tint,shade.a*(.044+.316*fade)*(1.-sky.z*.76));
        #include <colorspace_fragment>
      }
    `,
  })
  const reflection = new THREE.Mesh(lakeSilhouettes(root, compact), material)
  reflection.name = 'lake-reflections'
  reflection.frustumCulled = false
  root.add(reflection)
  return (race: Race, motion: boolean) => {
    time.value = motion ? race.elapsed : 0
    sky.value.set(Number(race.sky.night), Number(race.sky.dusk), race.sky.rain)
  }
}
