import * as THREE from 'three'
import { seeded } from './graphics.ts'

// A seamless 16 KiB lookup for large folds, narrow rays and the gaps between
// curtains. Generated once on the first visit, never streamed from the network.
export function auroraNoise() {
  const width = 4096
  const random = seeded(19071)
  const pixels = new Uint8Array(width * 4)
  const waves = [7, 17, 38, 83, 179, 391, 799, 1583].map((n) => {
    const knots = Array.from({ length: n }, () => random())
    return (x: number) => {
      const u = (x * n) / width
      const i = Math.floor(u)
      const t = u - i
      return knots[i] + (knots[(i + 1) % n] - knots[i]) * t * t * (3 - 2 * t)
    }
  })
  for (let i = 0; i < width; i++) {
    const [a, b, c, d, e, f, g, h] = waves.map((wave) => wave(i))
    pixels[i * 4] = 255 * (0.54 * b + 0.3 * c + 0.12 * d + 0.04 * e)
    pixels[i * 4 + 1] = 255 * (0.24 * d + 0.29 * e + 0.26 * f + 0.21 * g)
    pixels[i * 4 + 2] = 255 * (0.2 * f + 0.43 * g + 0.37 * h)
    pixels[i * 4 + 3] = 255 * (0.52 * a + 0.31 * b + 0.17 * c)
  }
  const map = new THREE.DataTexture(pixels, width, 1)
  map.wrapS = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Model a poleward curtain by its elevation at each azimuth. A narrow green
// lower edge fades into much taller violet rays. Every frequency wraps exactly
// across +/- pi, and separate phases make the curtains slide past one another.
export const auroraShader = `
 uniform sampler2D polarNoise;
 uniform float fjord,polarTime;
 vec3 curtain(float angle,float elevation,float t,float high){
   float x=angle*.1591549431;
   float drift=t*.0029;
   vec4 field=texture2D(polarNoise,vec2(x+drift,.5));
   float bend=sin(3.*angle-.23+t*.091);
   float fold=sin(7.*angle+.9+bend*1.95-t*.142);
   float base=.158+.104*high+.052*bend+.043*fold+.105*(field.r-.5);
   float d=elevation-base;
   float spread=.13+.11*field.a;
   float tail=max(0.,d)/spread;
   float lean=.019*sin(2.*angle+1.8-t*.07);
   vec4 threads=texture2D(polarNoise,vec2(x+.33+lean*d+drift*.63,.5));
   float ray=.34+1.08*threads.g+.31*threads.b;
   float energy=(.19+1.13*smoothstep(.16,.84,field.a))*ray;
   float veil=exp(-abs(d)*17.);
   float edge=smoothstep(-.023,.011,d);
   float streak=exp(-2.8*tail)*edge*(.61+threads.b*.63);
   vec3 lower=mix(vec3(.022,.86,.4),vec3(.031,.32,.82),high);
   vec3 upper=mix(vec3(.089,.241,.54),vec3(.44,.066,.66),high);
   vec3 tint=mix(lower,upper,smoothstep(.016,.168,d));
   return energy*(tint*(.52*streak+.058*veil)+upper*.14*edge*exp(-1.6*tail));
 }
 vec3 aurora(float angle,float altitude, float cloud){
   float haze=smoothstep(.045,.155,altitude)*(1.-smoothstep(.49,.88,altitude));
   vec3 far=curtain(angle+1.53,altitude,-polarTime*.66,1.);
   vec3 near=curtain(angle,altitude,polarTime,.0);
   return (near+.74*far)*haze*(1.-.83*cloud);
 }
`
