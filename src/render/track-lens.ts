import * as THREE from 'three'

// Camera diffusion in display space. Copy only this viewport so a headlamp
// in one half of a duel cannot bleed across the split. The HUD is separate.
export function trackLens() {
  const geometry = new THREE.PlaneGeometry(2, 2)
  const camera = new THREE.Camera()
  const bright = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  })
  const soft = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const frame = new THREE.FramebufferTexture(1, 1)
  frame.minFilter = frame.magFilter = THREE.LinearFilter
  const origin = new THREE.Vector2()
  const uniforms = {
    image: { value: frame },
    pixel: { value: new THREE.Vector2() },
    highlights: { value: bright.texture },
    spread: { value: soft.texture },
    radius: { value: 1 },
  }
  const panel = (code: string) => {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `varying vec2 st;
        void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `varying vec2 st;
        uniform vec2 pixel;
        uniform sampler2D image,highlights,spread;
        uniform float radius;
        ${code}`,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    mesh.frustumCulled = false
    return mesh
  }
  const extract = panel(`
    vec3 source(vec2 offset){
      vec3 c=texture2D(image,st+offset*pixel).rgb;
      float peak=max(c.r,max(c.g,c.b));
      return c*c*smoothstep(.70,.99,peak);
    }
    void main(){
      vec3 c=source(vec2(-1.,-1.))+source(vec2(1.,-1.));
      c+=source(vec2(-1.,1.))+source(vec2(1.,1.));
      gl_FragColor=vec4(.25*c,1.);
    }
  `)
  const blur = panel(`
    vec3 glow(float scale){
      float lod=max(0.,log2(radius)+scale);
      vec2 t=vec2(2.7,1.67)*pixel*exp2(lod);
      vec2 q=vec2(-1.67,2.7)*pixel*exp2(lod);
      vec3 blur=textureLod(highlights,st+t,lod).rgb+textureLod(highlights,st-t,lod).rgb;
      blur+=textureLod(highlights,st+q,lod).rgb+textureLod(highlights,st-q,lod).rgb;
      return blur*.25;
    }
    void main(){
      gl_FragColor=vec4(glow(.48)*.203+glow(2.15)*.185+glow(4.)*.154,1.);
    }
  `)
  const finish = panel(`
    void main(){
      vec3 c=texture2D(image,st).rgb;
      vec2 p=st*2.-1.;
      float v=dot(p,p);
      c*=1.-.094*smoothstep(.21,1.97,v);
      vec3 light=texture2D(spread,st).rgb;
      c+=light*(1.-c)*vec3(1.03,.968,.936);
      gl_FragColor=vec4(c,1.);
    }
  `)
  function draw(renderer: THREE.WebGLRenderer, x: number, width: number, height: number) {
    if (frame.image.width !== width || frame.image.height !== height) {
      frame.dispose()
      frame.image.width = width
      frame.image.height = height
      frame.needsUpdate = true
      bright.setSize(Math.max(1, Math.ceil(width / 4)), Math.max(1, Math.ceil(height / 4)))
      soft.setSize(bright.width, bright.height)
      uniforms.pixel.value.set(1 / width, 1 / height)
      uniforms.radius.value = Math.max(0.5, Math.min(width, height) / 810)
    }
    renderer.copyFramebufferToTexture(frame, origin.set(x, 0))
    renderer.setRenderTarget(bright)
    renderer.render(extract, camera)
    renderer.setRenderTarget(soft)
    renderer.render(blur, camera)
    renderer.setRenderTarget(null)
    renderer.render(finish, camera)
  }
  function dispose() {
    extract.material.dispose()
    blur.material.dispose()
    finish.material.dispose()
    geometry.dispose()
    bright.dispose()
    soft.dispose()
    frame.dispose()
  }
  return { draw, dispose }
}
