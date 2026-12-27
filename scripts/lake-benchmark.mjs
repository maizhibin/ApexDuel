// Fixed touch viewport and city traffic. Set BENCH_URL to repeat this run
// against a second revision's Vite development server on the same machine.
import { existsSync } from 'node:fs'
import { chromium, webkit } from '@playwright/test'
import { createServer } from 'vite'

const samples = Number(process.env.FRAMES ?? 120)
if (!Number.isInteger(samples) || samples < 10 || samples > 600) throw Error('Use 10 to 600 frames')
const engine = process.argv[2] ?? 'webkit'
if (!['chromium', 'webkit'].includes(engine)) throw Error('Choose webkit or chromium')
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const executablePath =
  engine === 'webkit'
    ? process.env.WEBKIT_EXECUTABLE_PATH
    : process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(chrome) ? chrome : undefined)
const browser = await (engine === 'webkit' ? webkit : chromium).launch({ executablePath })
let server
try {
  let base = process.env.BENCH_URL
  if (!base) {
    server = await createServer({
      server: { host: '127.0.0.1', hmr: false, watch: null },
      logLevel: 'error',
    })
    await server.listen()
    base = server.resolvedUrls.local[0]
  }
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    deviceScaleFactor: 3,
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(Error(`${r.status()} ${r.url()}`))
  })
  await page.route('**/bench.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><i></i><i></i>',
    }),
  )
  await page.goto(new URL('/bench.html', base).href)
  const results = await page.evaluate(async (samples) => {
    const { makeView } = await import('/src/render/view.ts')
    const { circuits, circuitFor } = await import('/src/game/circuit.ts')
    const { idleControls, makeRace, stepRace } = await import('/src/game/race.ts')
    const { enterStreet } = await import('/src/game/city-drive.ts')
    const { defaults } = await import('/src/game/vehicles.ts')
    const { index } = circuits.find((c) => c.series === 'city')
    const canvas = document.querySelector('canvas')
    const view = makeView(
      canvas,
      [...document.querySelectorAll('i')],
      [{ stability: 65 }, { stability: 65 }],
    )
    const gl = canvas.getContext('webgl2')
    const pixel = new Uint8Array(4)
    const controls = [{ ...idleControls(), gas: true }, idleControls()]
    const rows = []
    const warmup = 24
    const shots = [
      [-40],
      [65, 'cockpit'],
      [560],
      [1950],
      [2390],
      [2635],
      [4090, 'bumper'],
      [5840],
      [8390],
      [9540],
      [10860],
      [0, 'chase', 'rain'],
      [105, 'windshield', 'night'],
      [12000, 'chase', 'split'],
      [150, 'chase', 'reverse'],
    ]
    for (const [metres, camera = 'chase', scene = 'day'] of shots) {
      const circuit = circuitFor(index, scene === 'reverse')
      const vehicles = scene === 'split' ? ['m4', 'm4'] : ['m4']
      const race = makeRace(
        circuit,
        1,
        {
          ...defaults,
          vehicles,
          mode: scene === 'split' ? 'duel' : 'solo',
          city: { tour: true, traffic: 'normal' },
          weather: scene === 'rain' ? 'rain' : 'clear',
          time: scene === 'night' ? 'night' : 'day',
        },
        undefined,
        vehicles,
      )
      race.phase = 'racing'
      race.countdown = 0
      // Evolve the traffic, then put the drivers on the same paths in each
      // build. Two 120 Hz ticks correspond to 0.6 m of travel at 36 m/s.
      const pose = (frame) => {
        for (const car of race.cars) {
          car.distance = (car.id === 1 ? 5800 : circuit.reversed ? -metres : metres) + frame * 0.6
          car.offset = 1.93
          car.yaw = car.yawRate = car.rack = car.slip = car.steer = 0
          car.speed = 36
          enterStreet(circuit, car)
          car.street.relocations = 0
        }
      }
      const views = [camera, camera]
      view.glance()
      pose(-warmup)
      // Detached image elements load asynchronously. Measure the finished
      // scenery, including the legacy renderer when comparing revisions.
      const images = []
      const original = window.Image
      window.Image = new Proxy(original, {
        construct(target, args) {
          const image = Reflect.construct(target, args)
          images.push(image)
          return image
        },
      })
      try {
        view.draw(race, views, false)
      } finally {
        window.Image = original
      }
      await Promise.all(images.filter((image) => image.src).map((image) => image.decode()))
      await new Promise(requestAnimationFrame)
      const times = []
      let calls = 0,
        triangles = 0
      for (let i = -warmup; i < samples; i++) {
        const t = performance.now()
        stepRace(race, controls)
        stepRace(race, controls)
        pose(i)
        const draw = view.draw(race, views, false)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        if (i < 0) continue
        times.push(performance.now() - t)
        calls += draw.calls
        triangles += draw.triangles
      }
      const error = gl.getError()
      if (error || gl.isContextLost()) throw Error(`WebGL ${error} at ${metres} m`)
      times.sort((a, b) => a - b)
      const at = (p) => Number(times[Math.floor(p * times.length)].toFixed(2))
      rows.push({
        metres,
        camera,
        scene,
        calls: Math.round(calls / samples),
        triangles: Math.round(triangles / samples),
        medianMs: at(0.5),
        p95Ms: at(0.95),
      })
    }
    return { rows, size: [gl.drawingBufferWidth, gl.drawingBufferHeight] }
  }, samples)
  if (errors.length) throw new AggregateError(errors)
  console.log(
    `${engine} ${browser.version()}, touch 844x390, buffer ${results.size.join('x')}, ${samples} frames per scene`,
  )
  console.table(results.rows)
} finally {
  await browser.close()
  await server?.close()
}
