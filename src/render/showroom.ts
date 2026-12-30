import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import { type Model, vehicles } from '../game/vehicles.ts'
import { pick } from '../i18n.ts'
import { studioLights } from './finish.ts'
import { steerWheel, tyreRadius } from './wheels.ts'

// The full-size selector and the tuning panel share a renderer. An idle car
// only needs a new frame on selection, drag or resize.
export function makeStudio() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  const canvas = renderer.domElement
  const scene = new THREE.Scene()
  scene.environment = studioLights()
  scene.environmentIntensity = 0.72
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // The studio light and the physical car stay fixed as the camera orbits.
  // Paint, number plates and camera changes leave the shadow silhouette intact.
  renderer.shadowMap.autoUpdate = false
  const camera = new THREE.PerspectiveCamera(23, 1, 0.08, 46)
  const key = new THREE.DirectionalLight(0xfff6ec, 1.95)
  key.position.set(-3, 5, 5.5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, {
    left: -3.3,
    right: 3.3,
    bottom: -3.3,
    top: 3.3,
    near: 0.3,
    far: 18,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.012
  key.shadow.radius = 3
  const fill = new THREE.DirectionalLight(0xe6f4ff, 1.04)
  fill.position.set(4.8, 2.65, -6.3)
  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x5b5b66, 0.64), key, fill)
  let current: THREE.Group | undefined
  let source: THREE.Group | undefined
  let lastTurn = 0
  let lastLights = false
  let yaw = 2.31
  let elevation = 0.261
  let limits: THREE.Vector3[] = []
  let drag: { x: number; y: number; angle: number; elevation: number; id: number } | null = null

  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const aspect = w / h
    const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio), Math.sqrt(2400000 / (w * h)))
    const width = Math.round(w * scale),
      height = Math.round(h * scale)
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    // Fit the rotating car, including the wing and splitter, within the
    // available stage in both phone landscape and a tall desktop window.
    const facing = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(yaw) * Math.cos(elevation),
    )
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    const up = facing.clone().cross(right)
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5)
    let radius = 7.42
    for (const p of limits) {
      const extent = Math.max(Math.abs(p.dot(up)) / 0.92, Math.abs(p.dot(right)) / (aspect * 0.91))
      radius = Math.max(radius, p.dot(facing) + extent / tangent)
    }
    const flat = radius * Math.cos(elevation)
    camera.position.set(Math.sin(yaw) * flat, 0.49 + Math.sin(elevation) * radius, Math.cos(yaw) * flat)
    camera.lookAt(0, 0.49, 0)
    renderer.render(scene, camera)
  }
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'img')
  canvas.onpointerdown = (event) => {
    if (event.button !== 0 || drag) return
    canvas.setPointerCapture(event.pointerId)
    drag = { x: event.clientX, y: event.clientY, angle: yaw, elevation, id: event.pointerId }
  }
  canvas.onpointermove = (event) => {
    if (!drag || drag.id !== event.pointerId) return
    yaw = drag.angle - (5.7 * (event.clientX - drag.x)) / canvas.clientWidth
    elevation = clamp(drag.elevation + (event.clientY - drag.y) / canvas.clientHeight, 0.067, 0.77)
    draw()
  }
  canvas.onlostpointercapture = () => {
    drag = null
  }
  canvas.onkeydown = (e) => {
    if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return
    e.preventDefault()
    yaw += ((e.code === 'ArrowLeft' ? 1 : -1) * Math.PI) / 9
    draw()
  }
  const resize = new ResizeObserver(draw)
  resize.observe(canvas)
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    draw()
  })
  function show(host: HTMLElement, model: Model, car: THREE.Group, lights: boolean, turn: number) {
    if (canvas.parentNode !== host) {
      const showroom = host.id === 'turntable'
      yaw = showroom ? 2.26 : 2.31
      elevation = showroom ? 0.132 : 0.261
      host.append(canvas)
    }
    const replaced = source !== car
    if (replaced) {
      current?.removeFromParent()
      source = car
      // The race view owns the buffers and materials, even on cancellation.
      // Clone only the transforms so neither camera moves the other's car.
      current = car.clone()
      current.position.set(0, 0, 0)
      current.rotation.set(0, 0, 0)
      current.visible = true
      scene.add(current)
      const { length, width } = vehicles[model]
      limits = []
      for (const sign of [-1, 1]) {
        const x = width * 0.5 * sign
        for (const side of [-1, 1]) {
          limits.push(new THREE.Vector3(x, -0.445, length * 0.5 * side))
        }
        limits.push(
          new THREE.Vector3(x, model === 'formula' ? 0.6 : 0.947, length * 0.5),
          new THREE.Vector3(x, 0.847, 0.71),
        )
      }
    }
    if (replaced || turn !== lastTurn || lights !== lastLights) {
      current?.traverse((part) => {
        if (part.name === 'headlamps') part.visible = lights
        const front = part.name === 'front-wheel'
        if (front || part.name === 'rear-wheel')
          part.position.y = tyreRadius(model === 'formula' ? undefined : vehicles[model], front)
        if (front) steerWheel(part, vehicles[model], turn)
      })
      renderer.shadowMap.needsUpdate = true
      lastTurn = turn
      lastLights = lights
      canvas.setAttribute(
        'aria-label',
        `${vehicles[model].name}${pick('，可拖动或按左右方向键旋转', '. Drag or use the left and right arrow keys to rotate.')}`,
      )
    }
    draw()
  }
  function warm(car: THREE.Group) {
    return renderer.compileAsync(car, camera, scene)
  }
  function release() {
    current?.removeFromParent()
    renderer.renderLists.dispose()
    current = source = undefined
    drag = null
  }
  return { show, warm, release }
}
