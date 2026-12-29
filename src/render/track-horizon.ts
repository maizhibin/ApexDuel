import { DataTexture, LinearFilter, RepeatWrapping } from 'three'
import type { Circuit } from '../game/circuit.ts'
import { lightInterval } from './daylight.ts'

// Extend the terrain already used by the road past the 515 m camera.
// Each azimuth stores two height angles. A second pair of channels holds
// the neighbouring station so the horizon scrolls continuously between them.
const samples = 384
const directions = Array.from({ length: samples }, (_, i) => {
  const a = (2 * Math.PI * (i + 0.5)) / samples
  return { x: Math.sin(a), z: -Math.cos(a) }
})
export function trackHorizon() {
  const data = new Uint8Array(samples * 4)
  const texture = new DataTexture(data, samples, 1)
  texture.wrapS = RepeatWrapping
  texture.minFilter = texture.magFilter = LinearFilter
  const last = [-1, -1]
  let course: Circuit | undefined
  function update(circuit: Circuit, distance: number) {
    if (course !== circuit) {
      course = circuit
      last.fill(-1)
    }
    const { first, second, step, blend } = lightInterval(distance, circuit.length, 80)
    for (const index of [first, second]) {
      const slot = index % 2
      if (last[slot] === index) continue
      const origin = circuit.at(index * step)
      for (let i = 0; i < samples; i++) {
        const dir = directions[i]
        let close = -0.125,
          far = -0.125
        for (let r = 480; r <= 2400; r += r < 1120 ? 64 : 128) {
          const h = circuit.groundAt(origin.x + r * dir.x, origin.z + r * dir.z)
          // A visually estimated 16 m canopy, viewed from 2 m above the road.
          const slope = (h + 14 - origin.height) / r
          if (r < 1120) close = Math.max(close, slope)
          else far = Math.max(far, slope)
        }
        data[4 * i + slot * 2] = Math.min(255, Math.round(64 + 512 * close))
        data[4 * i + slot * 2 + 1] = Math.min(255, Math.round(64 + 512 * far))
      }
      last[slot] = index
      texture.needsUpdate = true
    }
    return first % 2 ? 1 - blend : blend
  }
  function dispose() {
    course = undefined
    texture.dispose()
  }
  return { texture, update, dispose }
}

// A cloud layer, lit from the same direction as the body and road. Keep
// the sky in linear light for the paint probes, including below the horizon.
export const trackSky = `
  uniform float trackSide, ridgeMix;
  vec3 landscapeSky(vec3 d,float yaw,float u,vec3 cloud){
    float h=max(0.,d.y);
    float a=length(d-lightDir);
    float halo=exp(-a*2.35);
    float top=smoothstep(.015,.57,h);
    float veil=exp(-h*6.1);
    float sun=exp(-a*9.5);
    float cumulus=smoothstep(.045,.92,cloud.r-.07*cloud.b);
    float vapour=texture2D(panorama,vec2(u+.395,clamp(.42+h*.70,.42,.995))).r;
    float cover=clamp(cumulus+.29*vapour*(1.-cumulus),0.,1.)*(1.-smoothstep(.42,.69,h));
    vec3 horizon=mix(vec3(.61,.726,.774),vec3(1.,.843,.60),halo);
    vec3 high=mix(vec3(.079,.294,.525),vec3(.028,.112,.266),top);
    vec3 air=mix(high,horizon,veil);
    vec3 lit=mix(vec3(.48,.572,.657),vec3(1.04,.99,.87),cumulus);
    if(dusk>0.){
      horizon=mix(vec3(.56,.321,.231),vec3(1.23,.614,.157),halo);
      high=mix(vec3(.115,.17,.273),vec3(.022,.041,.113),top);
      air=mix(high,horizon,exp(-h*4.9));
      lit=mix(vec3(.344,.218,.193),vec3(.929,.487,.226),cumulus);
      lit+=vec3(.592,.367,.131)*halo;
    }
    vec3 sky=mix(air,lit,cover*(.85-.49*veil));
    vec3 gold=mix(vec3(1.,.926,.773),vec3(1.,.627,.267),dusk);
    sky+=gold*(.30*halo+.66*sun+.99*exp(-a*38.))*(1.-.36*cover);
    sky+=vec3(1.,.978,.827)*(1.-smoothstep(.008,.0105,a));
    vec3 storm=mix(vec3(.167,.226,.286),vec3(.493,.573,.654),snow);
    storm=mix(storm,mix(vec3(.304,.208,.182),vec3(.048,.075,.122),top),dusk);
    sky=mix(sky,storm*(.58+.61*cover+.41*veil+.2*vapour),clouds);
    if(night>0.){
      sky=vec3(.0014,.0036,.012)+vec3(.019,.044,.078)*veil;
      sky+=vec3(.24,.47,.95)*(.049*halo+.26*sun+.43*exp(-a*40.));
      sky+=vec3(.71,.856,1.)*(1.-smoothstep(.010,.012,a));
      vec2 star=vec2(yaw,d.y)*220.;
      float spark=smoothstep(.977,1.,hash(floor(star)))*(1.-smoothstep(.02,.21,length(fract(star)-.5)));
      sky+=vec3(.48,.66,.94)*spark*smoothstep(.14,.37,h);
      sky=mix(sky,vec3(.013,.021,.039)*(1.+snow*.62+veil),clouds);
      sky+=vec3(.013,.018,.026)*cover;
    }
    if(d.y<.39){
      vec4 heights=texture2D(ridge,vec2(yaw*.15915494,.5));
      vec2 slopes=(255.*mix(heights.rg,heights.ba,ridgeMix)-64.)/512.;
      float treeline=hash(vec2(floor(yaw*1250.),.5))-.5;
      float elevation=d.y/max(.3,length(d.xz))+.003*treeline;
      vec3 mountains=mix(vec3(.141,.226,.272),vec3(.18,.144,.164),dusk);
      mountains=mix(mountains,vec3(.006,.013,.026),night);
      mountains+=gold*halo*(1.-night)*(.14+.19*dusk);
      vec3 mist=mix(mountains,sky,.38+.34*clouds);
      sky=mix(sky,mist,1.-smoothstep(slopes.y-.002,slopes.y+.003,elevation));
      // The base of the bundled panorama contains wooded slopes. Use just
      // this band for texture and let the local elevation grid set the edge.
      float slopeUV=clamp(.061+(elevation-slopes.x)*.83,.003,.088);
      vec3 woodland=texture2D(panorama,vec2(u*1.24+.33,slopeUV)).rgb;
      vec3 detail=(woodland-vec3(.041,.124,.143))*(1.-night)*(1.-clouds);
      vec3 hills=mix(mountains,sky,.079+.49*clouds);
      hills+=detail*mix(vec3(.492,.44,.37),vec3(.39,.22,.132),dusk);
      sky=mix(sky,hills,1.-smoothstep(slopes.x-.001,slopes.x+.0014,elevation));
    }
    return sky;
  }
`
