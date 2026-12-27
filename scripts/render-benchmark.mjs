// Run from the repository root with node scripts/render-benchmark.mjs.
// For an A/B test, set BENCH_URL to the Vite dev server for either revision.
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const scenarios = ['duel', 'solo', 'dry', 'loop', 'harbor-chase', 'lake-front', 'empty']
const requested = process.argv.slice(2)
if (requested.some((key) => !scenarios.includes(key))) throw Error(`Choose from ${scenarios.join(', ')}`)
const samples = Number(process.env.FRAMES ?? 96)
if (!Number.isInteger(samples) || samples < 10 || samples > 600) throw Error('Use 10 to 600 frames')
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const executablePath =
  process.env.PLAYWRIGHT_EXECUTABLE_PATH || (existsSync(chrome) ? chrome : undefined)
const browser = await chromium.launch({ executablePath })
let server
try {
  let base = process.env.BENCH_URL
  if (!base) {
    server = await createServer({
      server: { host: '127.0.0.1', port: 0, hmr: false },
      logLevel: 'error',
    })
    await server.listen()
    base = server.resolvedUrls.local[0]
  }
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  await page.route('**/bench.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}i{position:absolute;left:39%;top:2.4%;width:22%;height:6.5%}</style><canvas></canvas><i></i><i></i>',
    }),
  )
  await page.goto(new URL('/bench.html', base).href)
  const results = await page.evaluate(
    async ({ keys, samples }) => {
      const [{ makeView }, { circuitFor }, { makeRace }, { lampsOn }, { defaults }] = await Promise.all([
        import('/src/render/view.ts'),
        import('/src/game/circuit.ts'),
        import('/src/game/race.ts'),
        import('/src/game/setup.ts'),
        import('/src/game/vehicles.ts'),
      ])
      const canvas = document.querySelector('canvas')
      const { settingsFor } = await import('/src/game/gamepad.ts')
      const view = makeView(canvas, [...document.querySelectorAll('i')], [settingsFor(), settingsFor()])
      const gl = canvas.getContext('webgl2')
      const pixel = new Uint8Array(4)
      const flush = () => gl.readPixels(30, 20, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const quantile = (values, p = 0.5) =>
        Number(values.sort((a, b) => a - b)[Math.floor(p * values.length)].toFixed(2))
      return keys.map((key) => {
        const label = key.split('-')[0]
        const route = label === 'loop' ? 7 : label === 'lake' ? 10 : label === 'harbor' ? 8 : 0
        const mode = label === 'empty' ? 'trial' : label === 'solo' ? 'solo' : 'duel'
        const race = makeRace(circuitFor(route), 3, {
          ...defaults,
          mode,
          opponents: 5,
          duelOpponents: 4,
          weather: label === 'dry' ? 'clear' : 'rain',
          time: label === 'lake' ? 'night' : 'day',
        })
        race.phase = 'racing'
        race.countdown = 0
        const views = key.endsWith('chase')
          ? ['chase', 'chase']
          : key.endsWith('front')
            ? ['windshield', 'bumper']
            : ['cockpit', 'cockpit']
        // Prescribed motion takes steering, AI and frame rate out of the timing.
        const draw = (frame) => {
          race.elapsed = 9 + frame / 60
          for (const car of race.cars) {
            car.distance =
              (label === 'loop' ? 1330 : 50) + frame * 0.72 + [0, 10, 24, 43, 68, -15][car.id]
            car.offset = [-1.6, -0.7, 1.7, 1.2, -1.8, 2][car.id]
            car.speed = 43.2
            car.rpm = 0.81
            car.spin = car.rearSpin = car.distance
            car.braking = car.id === 1
            car.lights = lampsOn(car.lamps, race.sky)
          }
          return view.draw(race, views, true)
        }
        const submit = [],
          frameTime = [],
          triangles = [],
          calls = []
        for (let i = -11; i < samples; i++) {
          const start = performance.now()
          const stats = draw(Math.max(0, i))
          const cpu = performance.now() - start
          flush()
          if (i < 0) continue
          submit.push(cpu)
          frameTime.push(performance.now() - start)
          triangles.push(stats.triangles)
          calls.push(stats.calls)
        }
        const error = gl.getError()
        if (error || gl.isContextLost()) throw Error(`WebGL ${error} in ${key}`)
        return {
          key,
          draws: quantile(calls),
          triangles: quantile(triangles),
          submitMs: quantile(submit),
          syncMs: quantile(frameTime),
          p90Ms: quantile(frameTime, 0.9),
        }
      })
    },
    { keys: requested.length ? requested : scenarios, samples },
  )
  if (errors.length) throw new AggregateError(errors)
  console.log(`Chromium ${browser.version()}, 1280x720, ${samples} samples per scenario`)
  console.table(results)
} finally {
  await browser.close()
  await server?.close()
}
