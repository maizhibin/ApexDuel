import { DataTexture, LinearFilter, RepeatWrapping, RGFormat } from 'three'
import { hillRows } from '../game/city-data.ts'
import { hangzhouGeo } from '../game/hangzhou.ts'

// Keep the high ground beyond the 1850 m city camera in the sky, using
// two azimuth profiles from the same SRTM grid as the near terrain.
let cached: DataTexture | undefined
export function lakeHorizon() {
  if (cached) return cached
  const rows = hillRows.map((row) => atob(row))
  const n = 1024
  const data = new Uint8Array(n * 2)
  for (let i = 0; i < n; i++) {
    const angle = (2 * Math.PI * (i + 0.5)) / n
    const dx = Math.sin(angle),
      dz = -Math.cos(angle)
    for (let r = 1320; r < 8100; r += 36) {
      const { lon, lat } = hangzhouGeo(dx * r, dz * r)
      const x = ((lon - 120) * 3600 - 324) * 0.5,
        y = (1030 - (lat - 30) * 3600) * 0.5
      const a = Math.floor(x),
        b = Math.floor(y)
      if (a < 0 || b < 0 || a >= rows[0].length - 1 || b >= rows.length - 1) break
      const blend = (row: string) => row.charCodeAt(a) * (1 - x + a) + row.charCodeAt(a + 1) * (x - a)
      const h = blend(rows[b]) * (1 - y + b) + blend(rows[b + 1]) * (y - b)
      const k = i * 2 + Number(r >= 2800)
      data[k] = Math.min(255, Math.max(data[k], Math.round((3600 * h) / r)))
    }
  }
  const map = new DataTexture(data, n, 1, RGFormat)
  map.wrapS = RepeatWrapping
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  cached = map
  return map
}

export const lakeArea = `
  uniform float lakeSide;
  float lakeVisit(){
    return abs(lakeSide);
  }
`
export const lakeAir =
  lakeArea +
  `
  uniform sampler2D ridge, lakePhoto;
  vec3 hills(vec3 color,vec3 ray,float dusk,float grain,float diffusion){
    vec2 bearing=ray.xz*lakeSide+cameraPosition.xz*lakeSide/3400.;
    float angle=atan(bearing.x,-bearing.y);
    vec2 heights=texture2D(ridge,vec2(angle*.15915494,.5)).rg*(255./3600.);
    float contour=ray.y+.0012*grain;
    // Keep the SRTM outline. Extract forest variation from below the
    // photographed skyline, avoiding a second horizon or duplicate tower.
    float v=clamp(.092+contour*2.8,.01,.275);
    float u=1.-abs(mod(angle*.95492966+.51,2.)-1.);
    vec3 forest=texture2D(lakePhoto,vec2(u,v)).rgb;
    vec3 farColor=mix(vec3(.209,.312,.264)+forest*.45,vec3(.35,.244,.203),dusk);
    vec3 slope=mix(vec3(.079,.172,.11)+forest*.69,vec3(.177,.134,.12),dusk);
    color=mix(color,farColor,1.-smoothstep(heights.y+.002-diffusion,heights.y+.005+diffusion,contour));
    color=mix(color,slope,1.-smoothstep(heights.x+.001-diffusion,heights.x+.003+diffusion,contour));
    return color;
  }
`
