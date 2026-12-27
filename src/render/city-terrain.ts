import * as THREE from 'three'
import type { Point } from '../game/circuit.ts'
import { hillRows } from '../game/city-data.ts'
import { hangzhouInWater, hangzhouPoint, hangzhouWater } from '../game/hangzhou.ts'
import type { Race } from '../game/race.ts'
import { lakeAir, lakeHorizon } from './beishan-sky.ts'
import { lightDirection } from './daylight.ts'
import { batch, seeded, solid, type XYZ } from './graphics.ts'
import type { Surfaces } from './surfaces.ts'
import type { Loop } from './west-lake-loop.ts'

// Fill the land around the actual lake polygons. Each island is dry geometry,
// so a camera can look across the water from either shore without a stencil.
export function shorelineGeometry() {
  const outline = (ps: Point[]) => ps.map((p) => new THREE.Vector2(p.x, p.z))
  const land = new THREE.Shape(
    [
      [-7100, -7000],
      [8200, -7000],
      [8200, 8200],
      [-7100, 8200],
    ].map(([x, z]) => new THREE.Vector2(x, z)),
  )
  const rings = hangzhouWater.flatMap((body) => body.holes)
  const islands = rings.map((ring) => new THREE.Shape(outline(ring)))
  // Three ponds lie on islands inside the lake. Making them holes of the
  // mainland would feed overlapping contours to the polygon triangulator.
  for (const { outer } of hangzhouWater) {
    const { x, z } = outer[0]
    const index = rings.findIndex((ring) => {
      let a = ring[ring.length - 1],
        inside = false
      for (const b of ring) {
        if (a.z > z !== b.z > z && x < a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)) inside = !inside
        a = b
      }
      return inside
    })
    const parent = islands[index] ?? land
    parent.holes.push(new THREE.Path(outline(outer)))
  }
  return new THREE.ShapeGeometry([land, ...islands])
}

function shoreline(parent: THREE.Group, mat: Surfaces, loop: Loop) {
  const bank = batch(mat.base)
  mat.grass.map = loop.lawn.map
  for (const { outer, holes } of hangzhouWater) {
    for (const ring of [outer, ...holes]) {
      let p = ring.at(-1) as Point
      for (const q of ring) {
        const span = Math.hypot(q.x - p.x, q.z - p.z)
        bank.quad(
          [p.x, -1.64, p.z],
          [q.x, -1.64, q.z],
          [q.x, -0.06, q.z],
          [p.x, -0.06, p.z],
          '#454e43',
          loop.bank,
          0,
          0,
          Math.max(1, span / 2.4),
          1,
          '#8d9076',
        )
        p = q
      }
    }
  }
  bank.addTo(parent)
  const shape = shorelineGeometry()
  shape.rotateX(Math.PI / 2).translate(0, -0.06, 0)
  const uv = shape.getAttribute('uv')
  const colors = new THREE.BufferAttribute(new Float32Array(uv.count * 3), 3)
  for (let i = 0; i < uv.count; i++) {
    // Keep the photographed lawn at a legible scale at Changqiao.
    uv.setXY(i, uv.getX(i) / 52, uv.getY(i) / 52)
    const patch = 0.82 + 0.26 * Math.sin(uv.getX(i) * 0.17 + uv.getY(i) * 0.11)
    colors.setXYZ(i, 0.84 * patch, 0.94 * patch, 0.68 * patch)
  }
  shape.setAttribute('color', colors)
  parent.add(new THREE.Mesh(shape, mat.grass))
}

// Sampled Terrain Tiles / SRTM background heights, in metres. Retain the
// measured silhouette outside the smoothed corridor around city streets.
function ridges(parent: THREE.Group, mat: Surfaces) {
  const b = batch(mat.grass)
  const random = seeded(883)
  const data = hillRows.map((row) => atob(row))
  let previous: XYZ[] = []
  for (let j = 0; j < data.length; j++) {
    const row: XYZ[] = []
    for (let i = 0; i < data[j].length; i++) {
      const p = hangzhouPoint(120 + (324 + i * 2) / 3600, 30 + (1030 - j * 2) / 3600)
      const h = hangzhouInWater(p.x, p.z) ? 0 : data[j].charCodeAt(i)
      const pt: XYZ = [p.x, h - 3.2, p.z]
      row.push(pt)
      if (!i || !j) continue
      const a = previous[i - 1],
        d = row[i - 1],
        v = previous[i]
      if (Math.max(pt[1], a[1], d[1], v[1]) < 0) continue
      const north = (a[1] + v[1] - pt[1] - d[1]) / 105
      const gain = Math.max(0.15, Math.min(0.76, 0.47 + 0.24 * north + 0.11 * random()))
      const color = new THREE.Color(0.34 * gain, 0.62 * gain, 0.38 * gain)
      b.quad(a, v, pt, d, color, undefined, 0, 0, 2.75, 2.75)
    }
    previous = row
  }
  b.addTo(parent)
}

// A shallow jade base, wind ripples, an angle-dependent sky reflection and
// a narrow sun path. The same day and rain state also drives the wet roads.
export function cityTerrain(parent: THREE.Group, mat: Surfaces, loop: Loop) {
  shoreline(parent, mat, loop)
  ridges(parent, mat)
  const time = { value: 0 },
    sky = { value: new THREE.Vector3() },
    sun = { value: new THREE.Vector3() }
  const material = solid(undefined, { vertexColors: false })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      lakeTime: time,
      lakeSky: sky,
      lakeSun: sun,
      lakeSide: { value: parent.rotation.y === 0 ? 1 : -1 },
      ridge: { value: lakeHorizon() },
      lakePhoto: { value: loop.hills.map },
    })
    shader.vertexShader =
      'varying vec3 lakePosition;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nlakePosition=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    shader.fragmentShader =
      `varying vec3 lakePosition;
      uniform float lakeTime;
      uniform vec3 lakeSky,lakeSun;
      ${lakeAir}
      float hashWave(vec2 p) {
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float waterNoise(vec2 p){
        vec2 i=floor(p);
        vec2 t=fract(p); t=t*t*(3.-2.*t);
        return mix(mix(hashWave(i),hashWave(i+vec2(1,0)),t.x),mix(hashWave(i+vec2(0,1)),hashWave(i+1.),t.x),t.y);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 viewLine=lakePosition-cameraPosition;
      vec3 ray=normalize(viewLine);
      vec2 p=lakePosition.xz;
      float dist=length(viewLine);
      float wave=waterNoise(p*vec2(.55,3.9)+lakeTime*vec2(.22,.65));
      float wake=waterNoise(p*vec2(3.2,1.2)+lakeTime*vec2(-.7,.29));
      float grain=waterNoise(p*.23+vec2(0.,lakeTime*.12));
      float dark=lakeSky.x, twilight=lakeSky.y, rain=lakeSky.z;
      float strength=.24*(1.-smoothstep(50.,340.,dist))+.022;
      vec3 normal=normalize(vec3(strength*(wake-.5),1.,strength*(wave-.5)));
      vec3 mirror=reflect(ray,normal);
      float grazing=pow(1.-max(0.,mirror.y),4.);
      vec3 jade=mix(vec3(.018,.124,.138),vec3(.046,.245,.24),grain);
      vec3 skyTint=mix(vec3(.29,.54,.69),vec3(.81,.47,.34),twilight);
      vec3 color=mix(jade,skyTint,.54*grazing+.07+.2*wave);
      // The real banks occlude the water. Reflect the same distant ridge
      // as the sky, with fine ripples fading to a smoother far shore.
      float bay=lakeVisit();
      if(bay>0.){
        float near=1.-smoothstep(25.,195.,dist);
        float ripple=waterNoise(p*vec2(1.8,10.5)+lakeTime*vec2(-.33,1.19));
        vec3 surface=normalize(vec3(wake-.5,0.,wave-.5)*(.009+.065*near)+vec3((ripple-.5)*.024*near,1.,(ripple-.5)*.023*near));
        mirror=mix(mirror,reflect(ray,surface),bay);
        vec3 clouds=mix(vec3(.61,.726,.73),vec3(.834,.438,.201),twilight);
        vec3 reflection=hills(clouds,mirror,twilight,wave,.032+.084*near);
        vec3 deep=mix(vec3(.025,.085,.066),vec3(.072,.171,.165),grain*.55+wave*.45);
        float fresnel=pow(1.-clamp(mirror.y,0.,1.),5.);
        vec3 lake=mix(deep,reflection,.11+.42*fresnel);
        lake*=.61+.39*smoothstep(7.,46.,dist)+.08*near*(ripple-.5);
        color=mix(color,lake,bay);
      }
      color=mix(color,vec3(.046,.091,.132)*(.57+.77*wave),rain*.77);
      color=mix(color,vec3(.009,.027,.055)*(.65+.62*wave),dark);
      float highlight=max(0.,dot(mirror,lakeSun));
      color+=mix(vec3(1.,.75,.39),vec3(.63,.83,1.),dark)*(pow(highlight,58.)*.19+pow(highlight,880.)*1.43)*(1.-rain*.82);
      outgoingLight=color;
      #include <opaque_fragment>`,
      )
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(13600, 13600), material)
  water.rotation.x = -Math.PI / 2
  water.position.y = -1.5
  parent.add(water)
  return (race: Race, motion: boolean) => {
    time.value = motion ? race.elapsed : 0
    sky.value.set(Number(race.sky.night), Number(race.sky.dusk), race.sky.rain)
    sun.value.copy(lightDirection(race.sky))
  }
}
