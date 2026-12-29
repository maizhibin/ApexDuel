import * as THREE from 'three'
import { auroraShader } from './aurora.ts'
import { lakeAir } from './beishan-sky.ts'
import { paintTexture, seeded, solid, tile } from './graphics.ts'
import { cityPaint } from './lake-asphalt.ts'
import { trackSky } from './track-horizon.ts'

function noiseTexture(ground = false, polar = false) {
  const rand = seeded(ground ? 85 : 21)
  const side = 1024
  return tile(
    paintTexture(side, side, (ctx) => {
      const img = ctx.createImageData(side, side)
      const data = img.data
      for (let i = 0; i < data.length; i += 4) {
        const n = (rand() + rand() + rand() - 1.5) * (ground ? 64 : 51)
        data[i] = (polar ? 198 : ground ? 105 : 96) + n
        data[i + 1] = (polar ? 218 : ground ? 153 : 98) + n
        data[i + 2] = (polar ? 237 : ground ? 57 : 104) + n
        data[i + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
      for (const size of [128, 48, 16, 8]) {
        const patch = document.createElement('canvas')
        patch.width = patch.height = size
        const pc = patch.getContext('2d')
        if (!pc) continue
        for (let i = 0; i < size * size; i++) {
          pc.fillStyle = rand() < 0.5 ? '#000' : '#fff'
          pc.fillRect(i % size, Math.floor(i / size), 1, 1)
        }
        ctx.globalAlpha = ground ? 0.062 : 0.022
        ctx.drawImage(patch, 0, 0, side, side)
      }
      if (ground && !polar) {
        ctx.fillStyle = '#233602'
        ctx.globalAlpha = 0.14
        ctx.fillRect(0, 0, side, side / 2)
      }
      ctx.globalAlpha = 1
    }),
  )
}

// Rubber, tar seams and fine aggregate are on different scales to keep asphalt
// detailed near the chase cameras without turning it into a repeated pattern.
function roadSurface(city: boolean) {
  const rand = seeded(91)
  const tex = tile(
    paintTexture(1024, 2048, (ctx) => {
      ctx.fillStyle = '#606268'
      ctx.fillRect(0, 0, 1024, 2048)
      for (let i = 0; i < 11; i++) {
        const gradient = ctx.createLinearGradient(0, 0, 1024, 0)
        const x = i / 12 + 0.075
        gradient.addColorStop(0, '#0000')
        gradient.addColorStop(x, rand() < 0.72 ? '#1015230d' : '#e9eced0c')
        gradient.addColorStop(1, '#0000')
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, 1024, 2048)
      }
      for (const x of city ? [88, 188, 326, 431, 592, 697, 835, 935] : [315, 422, 602, 709]) {
        const g = ctx.createLinearGradient(x - 66, 0, x + 66, 0)
        g.addColorStop(0, '#12121a00')
        g.addColorStop(0.5, '#080a1445')
        g.addColorStop(1, '#12121a00')
        ctx.fillStyle = g
        ctx.fillRect(x - 66, 0, 132, 2048)
        for (let n = 0; n < 125; n++) {
          const x0 = x + (rand() + rand() - 1) * 43
          const y = rand() * 2048
          const l = rand() * 850
          ctx.lineWidth = rand() * 5 + 0.8
          ctx.strokeStyle = `rgba(10,13,17,${rand() * 0.05})`
          for (const dy of [0, -2048]) {
            ctx.beginPath()
            ctx.moveTo(x0, y + dy)
            ctx.lineTo(x0 + (rand() - 0.5) * 7, y + l + dy)
            ctx.stroke()
          }
        }
      }
      for (let i = 0; i < 2100; i++) {
        ctx.fillStyle = rand() > 0.48 ? '#05081609' : '#ffffff08'
        ctx.fillRect(rand() * 1024, rand() * 2048, rand() * 2.4, rand() * 120)
      }
      for (const x of [105, 512, 919]) {
        ctx.fillStyle = '#21252d44'
        ctx.fillRect(x, 0, 1.5, 2048)
        ctx.fillStyle = '#bcc0c327'
        ctx.fillRect(x + 2, 0, 1, 2048)
      }
      for (let i = 0; i < 20000; i++) {
        const x = rand() * 1024
        if (x > 135 && x < 880 && rand() < 0.85) continue
        ctx.fillStyle = '#11151d5a'
        ctx.fillRect(x, rand() * 2048, rand() * 2 + 0.3, rand() * 4)
      }
      if (city) cityPaint(ctx)
      const image = ctx.getImageData(0, 0, 1024, 2048)
      const data = image.data
      for (let i = 0; i < data.length; i += 4) {
        const light = (rand() + rand() + rand() - 1.5) * 29
        for (let j = i; j < i + 3; j++) data[j] += light
      }
      ctx.putImageData(image, 0, 0)
    }),
  )
  const material = solid(tex)
  return material
}

export function surfaceMaterials(polar = false, city = false) {
  const tarmac = noiseTexture()
  const paint = solid(
    tile(
      paintTexture(512, 512, (ctx) => {
        const rand = seeded(8971)
        ctx.fillStyle = '#f7f6ee'
        ctx.fillRect(0, 0, 512, 512)
        for (let i = 0; i < 16000; i++) {
          ctx.fillStyle = rand() < 0.94 ? '#413f401d' : '#33333a75'
          ctx.fillRect(rand() * 512, rand() * 512, rand() * 2, rand() * 8)
        }
      }),
    ),
  )
  const mesh = tile(
    paintTexture(256, 256, (ctx) => {
      ctx.lineWidth = 1.8
      ctx.strokeStyle = '#29303bec'
      for (let x = -256; x < 512; x += 32) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x + 256, 256)
        ctx.moveTo(x, 0)
        ctx.lineTo(x - 256, 256)
        ctx.stroke()
      }
      ctx.fillStyle = '#2b3340eb'
      ctx.fillRect(0, 0, 256, 5)
      ctx.fillRect(0, 125, 256, 2.5)
      ctx.fillRect(0, 0, 4, 256)
    }),
  )
  const finish = tile(
    paintTexture(128, 128, (ctx) => {
      ctx.drawImage(paint.map?.image as HTMLCanvasElement, 0, 0, 128, 128)
      ctx.fillStyle = '#1c2029e8'
      ctx.fillRect(0, 0, 64, 64)
      ctx.fillRect(64, 64, 64, 64)
    }),
  )
  const shadow = solid(undefined, {
    transparent: true,
    depthWrite: false,
    opacity: 0.37,
    forceSinglePass: true,
  })
  const fence = solid(mesh, {
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    opacity: 0.82,
  })
  const gravel = solid(tarmac)
  const grass = solid(noiseTexture(true, polar))
  return {
    base: solid(),
    road: roadSurface(city),
    grass,
    gravel,
    paint,
    finish: solid(finish),
    shadow,
    fence,
  }
}
export type Surfaces = ReturnType<typeof surfaceMaterials>

// Tiny stand-ins let the menus and even the first lap run independently of
// the two large scenery downloads. Keep the tree atlas UVs used by the tracks.
export function sceneryTextures(changed: () => void) {
  const sky = paintTexture(1, 32, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 32)
    gradient.addColorStop(0, '#4184bd')
    gradient.addColorStop(0.84, '#cfdfeb')
    gradient.addColorStop(1, '#709182')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 1, 32)
  })
  sky.anisotropy = 1
  const trees = paintTexture(192, 96, (ctx) => {
    const random = seeded(37)
    for (const [x, radius] of [
      [23, 20],
      [68, 20],
      [123, 30],
      [173, 15],
    ]) {
      ctx.fillStyle = '#504538'
      ctx.fillRect(x - 2, 50, 4, 46)
      for (let i = 0; i < 48; i++) {
        const y = 78 - i * 1.4
        const spread = radius * Math.sin((i / 48) * Math.PI) * 0.6
        ctx.fillStyle = i < 24 ? '#254734' : '#40633b'
        ctx.beginPath()
        ctx.arc(x + (random() * 2 - 1) * spread, y, radius * 0.4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  })
  function load(map: THREE.Texture, path: string) {
    const image = new Image()
    image.decoding = 'async'
    image.fetchPriority = 'low'
    image.onload = () => {
      // A race may already have uploaded the smaller texture. Allocate fresh
      // GPU storage for the new size while keeping all material references.
      map.dispose()
      map.image = image
      map.needsUpdate = true
      changed()
    }
    image.src = path
  }
  function loadScenery() {
    load(sky, './art/summits.webp')
    load(trees, './art/trees.webp')
  }
  // Even offscreen images can delay window.load and WebKit's fonts.ready.
  if (document.readyState === 'complete') loadScenery()
  else window.addEventListener('load', loadScenery, { once: true })
  return { sky, trees }
}

export function makeSky(panorama: THREE.Texture) {
  panorama.wrapS = THREE.MirroredRepeatWrapping
  panorama.colorSpace = THREE.SRGBColorSpace
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: {
        panorama: { value: panorama },
        lowland: { value: 0 },
        lakeSide: { value: 0 },
        trackSide: { value: 0 },
        ridgeMix: { value: 0 },
        ridge: { value: null as THREE.Texture | null },
        lakePhoto: { value: null as THREE.Texture | null },
        canyon: { value: 0 },
        fjord: { value: 0 },
        polarNoise: { value: null as THREE.Texture | null },
        polarTime: { value: 0 },
        lightDir: { value: new THREE.Vector3() },
        dusk: { value: 0 },
        night: { value: 0 },
        clouds: { value: 0 },
        snow: { value: 0 },
      },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        vec4 projected = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = projected.xyww;
      }
    `,
      fragmentShader: `
      uniform sampler2D panorama;
      uniform vec3 lightDir;
      uniform float dusk,night,clouds,snow,lowland,canyon;
      ${auroraShader}
      varying vec3 ray;
      float hash(vec2 p) {
        vec3 p3=fract(p.xyx * vec3(.1031,.103,.0973));
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      ${lakeAir}
      ${trackSky}
      // Reuse the panorama's ridge detail and cloud shapes. Distance to the
      // world-space sun controls the warm horizon, with cool hills in shade.
      vec3 evening(vec3 d, vec3 texel, float u, float v, float luminance){
        float altitude=max(0.,d.y);
        float angle=length(d-lightDir);
        float scatter=exp(-angle*2.1);
        float summit=smoothstep(.23,.32,v)*smoothstep(.49,.81,texel.b);
        float air=max(summit,smoothstep(.365,.393,v));
        float height=smoothstep(.065,.39,altitude);
        vec3 ember=mix(vec3(.56,.193,.137),vec3(1.03,.345,.047),scatter);
        vec3 gradient=mix(ember,vec3(.049,.087,.213),height);
        gradient=mix(gradient,vec3(.013,.025,.103),smoothstep(.42,.96,altitude));
        float cloud=smoothstep(.08,.96,texel.r-.1*texel.b)*(1.-smoothstep(.83,1.,v));
        // A layer of high-altitude wisps catches the last direct sunlight.
        float veil=texture2D(panorama,vec2(u+.282,clamp(.39+1.18*altitude,.4,.98))).r;
        cloud+=.39*veil*(1.-smoothstep(.28,.55,altitude));
        vec3 highlights=mix(vec3(.79,.265,.171),vec3(1.,.643,.237),scatter);
        vec3 heavens=mix(gradient,highlights,min(cloud,.98)*(.81-.48*height));
        vec3 rock=vec3(.055,.052,.116)+vec3(.43,.23,.18)*luminance;
        rock+=vec3(.46,.176,.051)*smoothstep(.15,.56,texel.r);
        rock+=vec3(.14,.059,.022)*scatter;
        vec3 colour=mix(rock,heavens,air);
        // A soft atmospheric aureole and a separate bright solar disc, both
        // obscured by rain and snow. No screen overlays or flare geometry.
        colour+=vec3(.99,.427,.111)*exp(-angle*8.5)*(.15+.85*air);
        colour+=vec3(.84,.62,.358)*exp(-angle*31.)*air;
        colour+=vec3(1.,.94,.78)*(1.-smoothstep(.014,.016,angle))*air;
        return colour;
      }
      void main(){
        vec3 d = normalize(ray);
        float yaw = atan(d.x, -d.z);
        // For the lowland venues sample the upper, cloud-filled band of the
        // panorama and blend into haze instead of placing Alps on the horizon.
        float altitude=asin(clamp(d.y,-1.,1.));
        float v=mix(.105+1.33*altitude+dusk*(.028+.31*altitude),.418+max(0.,altitude)*.96,lowland);
        // Fold before sampling so the mip level stays continuous at +/- pi.
        float u = 1.0 - abs(mod(0.532 + yaw/3.14159265 + (trackSide<0.?1.:0.),2.0)-1.0);
        vec3 c = texture2D(panorama, vec2(u, clamp(v,0.,1.))).rgb;
        if(trackSide!=0.){
          gl_FragColor=vec4(landscapeSky(d,yaw,u,c),1.);
          #include <colorspace_fragment>
          return;
        }
        float luminance=dot(c,vec3(.24,.62,.14));
        if(night>0.) {
          float horizon=exp(-max(0.,d.y)*5.);
          vec3 midnight=vec3(.001,.003,.014)+vec3(.023,.047,.091)*horizon;
          vec3 low=mix(vec3(.005,.010,.027),vec3(.046,.08,.135),luminance);
          midnight=mix(low,midnight,smoothstep(.105,.29,d.y));
          vec2 star=vec2(yaw,d.y)*220.;
          float mote=length(fract(star)-.5);
          float seed=hash(floor(star));
          midnight+=vec3(.63,.81,1.)*smoothstep(.976,1.,seed)*(1.-smoothstep(.02,.21,mote))*smoothstep(.16,.34,d.y);
          float moon=length(d-lightDir);
          midnight+=vec3(.49,.71,1.)*(.22*exp(-moon*15.)+1.-smoothstep(.022,.024,moon));
          c=mix(midnight,vec3(.017,.028,.055)*(.72+.68*luminance+.6*snow),clouds);
        } else {
          if(dusk>0.) {
            c=evening(d,c,u,v,luminance);
          } else {
            float rock=canyon*(1.-smoothstep(.365,.402,v))*(1.-smoothstep(.52,.82,c.b));
            c=mix(c,vec3(.69,.245,.097)*(.56+1.04*luminance),rock);
            c=mix(c,vec3(.025,.18,.59),smoothstep(.85,1.3,v));
            float haze=1.-smoothstep(.0,.24,d.y);
            vec3 veil=mix(vec3(.54,.72,.88),vec3(.80,.56,.40),canyon);
            c=mix(c,veil,haze*(.17+.57*lowland));
            if(fjord>0.) {
              float frost=(1.-smoothstep(.31,.44,v))*(1.-smoothstep(.65,.91,c.b));
              c=mix(c,vec3(.58,.81,1.)*(.095+1.28*luminance),.91*frost);
            }
            c+=vec3(.64,.57,.38)*exp(-length(d-lightDir)*6.);
          }
          if(clouds>0.) {
            vec3 ceiling=mix(vec3(.21,.27,.35),vec3(.51,.61,.72),snow);
            vec3 storm=ceiling*(.52+.87*luminance+.19*(1.-smoothstep(.06,.32,d.y)));
            vec3 twilight=mix(vec3(.31,.176,.17),vec3(.058,.083,.162),smoothstep(.07,.4,d.y));
            storm=mix(storm,twilight*(.43+1.05*luminance+.32*snow),dusk);
            c=mix(c,storm,clouds);
          }
        }
        if(fjord>0. && night>0. && altitude>.045){
          c+=aurora(yaw,altitude,clouds);
        }
        if(lakeSide!=0.&&night==0.){
          float amount=lakeVisit()*(1.-clouds);
          float humidity=exp(-max(0.,d.y)*3.7);
          vec3 haze=mix(vec3(.8,.86,.86),vec3(.326,.532,.722),smoothstep(.015,.58,d.y));
          vec3 air=mix(c,haze,(.34+.47*humidity)*(1.-dusk));
          if(d.y<.09)air=hills(air,d,dusk,hash(floor(vec2(yaw*950.,0.))),0.);
          c=mix(c,air,amount);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  )
  // The vertex shader places the panorama at maximum depth. Render after
  // opaque geometry so mobile GPUs can skip occluded sky fragments.
  sky.renderOrder = 100
  sky.frustumCulled = false
  return sky
}

export function reflections(scene: THREE.Scene) {
  // Capture the actual mountain panorama, pit buildings and asphalt from the
  // grid before any of the cars appear in front of the probe.
  const target = new THREE.WebGLCubeRenderTarget(256)
  const probe = new THREE.CubeCamera(0.14, 515, target)
  probe.position.set(0, 1.24, 32)
  const refresh = (renderer: THREE.WebGLRenderer) => probe.update(renderer, scene)
  // Default framebuffer and linear offscreen targets need separate programs.
  // Queue the latter together before the six probe renders need the results.
  function prepare(renderer: THREE.WebGLRenderer, root: THREE.Group, camera: THREE.Camera) {
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.compile(root, camera, scene)
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  return { texture: target.texture, refresh, prepare }
}
