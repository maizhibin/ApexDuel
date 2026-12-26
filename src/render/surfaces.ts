import * as THREE from 'three'
import { paintTexture, seeded, solid, tile } from './graphics.ts'

function noiseTexture(ground = false) {
  const rand = seeded(ground ? 85 : 21)
  const side = 1024
  return tile(
    paintTexture(side, side, (ctx) => {
      const img = ctx.createImageData(side, side)
      const data = img.data
      for (let i = 0; i < data.length; i += 4) {
        const n = (rand() + rand() + rand() - 1.5) * (ground ? 64 : 51)
        data[i] = (ground ? 105 : 96) + n
        data[i + 1] = (ground ? 153 : 98) + n
        data[i + 2] = (ground ? 57 : 104) + n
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
      if (ground) {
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
function roadSurface() {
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
      for (const x of [315, 422, 602, 709]) {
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
      const image = ctx.getImageData(0, 0, 1024, 2048)
      const data = image.data
      for (let i = 0; i < data.length; i += 4) {
        const light = (rand() + rand() + rand() - 1.5) * 37
        for (let j = i; j < i + 3; j++) data[j] += light
      }
      ctx.putImageData(image, 0, 0)
    }),
  )
  const material = solid(tex)
  return material
}

export function surfaceMaterials() {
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
  const grass = solid(noiseTexture(true))
  return {
    base: solid(),
    road: roadSurface(),
    grass,
    gravel,
    paint,
    finish: solid(finish),
    shadow,
    fence,
  }
}
export type Surfaces = ReturnType<typeof surfaceMaterials>

export function makeSky(panorama: THREE.Texture) {
  panorama.wrapS = THREE.MirroredRepeatWrapping
  panorama.colorSpace = THREE.SRGBColorSpace
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: {
        panorama: { value: panorama },
        lowland: { value: 0 },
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
      uniform float night,clouds,snow,lowland;
      varying vec3 ray;
      float hash(vec2 p) {
        vec3 p3=fract(p.xyx * vec3(.1031,.103,.0973));
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      void main(){
        vec3 d = normalize(ray);
        float yaw = atan(d.x, -d.z);
        // For the lowland venues sample the upper, cloud-filled band of the
        // panorama and blend into haze instead of placing Alps on the horizon.
        float altitude=asin(clamp(d.y,-1.,1.));
        float v=mix(.105+1.33*altitude,.418+max(0.,altitude)*.96,lowland);
        // Fold before sampling so the mip level stays continuous at +/- pi.
        float u = 1.0 - abs(mod(0.532 + yaw/3.14159265,2.0)-1.0);
        vec3 c = texture2D(panorama, vec2(u, clamp(v,0.,1.))).rgb;
        c = mix(c, vec3(0.025,0.18,0.59), smoothstep(0.85,1.3,v));
        c = mix(c,vec3(.51,.70,.88),lowland*(1.-smoothstep(.0,.17,d.y))*.74);
        float luminance=dot(c,vec3(.24,.62,.14));
        float overcast=clouds*(1.-.28*max(0.,d.y));
        vec3 cloud=mix(vec3(.235,.295,.37),vec3(.54,.625,.735),snow)*(.7+.64*luminance);
        c=mix(c,cloud,overcast);
        if(night>0.) {
          float horizon=exp(-max(0.,d.y)*5.);
          vec3 midnight=vec3(.001,.003,.014)+vec3(.023,.047,.091)*horizon;
          vec3 low=mix(vec3(.005,.010,.027),vec3(.046,.08,.135),luminance);
          midnight=mix(low,midnight,smoothstep(.105,.29,d.y));
          vec2 star=vec2(yaw,d.y)*220.;
          float mote=length(fract(star)-.5);
          float seed=hash(floor(star));
          midnight+=vec3(.63,.81,1.)*smoothstep(.976,1.,seed)*(1.-smoothstep(.02,.21,mote))*smoothstep(.16,.34,d.y);
          float moon=length(d-normalize(vec3(.244,.284,-1.)));
          midnight+=vec3(.49,.71,1.)*(.22*exp(-moon*15.)+1.-smoothstep(.022,.024,moon));
          c=mix(midnight,vec3(.017,.028,.055)*(.72+.68*luminance+.6*snow),clouds);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    }),
  )
  sky.renderOrder = -100
  sky.frustumCulled = false
  return sky
}

export function reflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  // Capture the actual mountain panorama, pit buildings and asphalt from the
  // grid before any of the cars appear in front of the probe.
  const target = new THREE.WebGLCubeRenderTarget(256)
  const probe = new THREE.CubeCamera(0.14, 515, target)
  probe.position.set(0, 1.24, 32)
  const refresh = () => probe.update(renderer, scene)
  return { texture: target.texture, refresh }
}
