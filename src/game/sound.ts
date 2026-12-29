import type { CameraMode } from './camera.ts'
import { clamp } from './circuit.ts'
import {
  combustion,
  effects,
  finishEffects,
  type MenuCue,
  menuSample,
  sampleRate,
} from './engine-samples.ts'
import type { Broadcast } from './finish-line.ts'
import type { Car, Race } from './race.ts'
import { enclosed, engineMix, impact, rival, roadMix } from './sound-mix.ts'
import type { Model } from './vehicles.ts'

function soundBank(ctx: BaseAudioContext) {
  function buffer(...channels: Float32Array[]) {
    const result = ctx.createBuffer(channels.length, channels[0].length, sampleRate)
    channels.forEach((data, channel) => {
      result.getChannelData(channel).set(data)
    })
    return result
  }
  const fx = effects()
  const motors = new Map<Model, { exhaust: AudioBuffer; intake: AudioBuffer; turbo: boolean }>()
  return {
    air: buffer(...fx.air),
    gearbox: buffer(fx.gearbox),
    slip: buffer(fx.slip),
    kerb: buffer(fx.kerb),
    grit: buffer(fx.grit),
    shift: buffer(fx.shift),
    impact: buffer(fx.impact),
    lift: buffer(fx.lift),
    vent: buffer(fx.vent),
    finale: buffer(finishEffects(-1), finishEffects(1)),
    motor(car: Car) {
      // Weather updates can replace car.spec. Cache by the immutable model.
      let cached = motors.get(car.model)
      if (!cached) {
        const { exhaust, intake, turbo } = combustion(car.spec)
        cached = { exhaust: buffer(...exhaust), intake: buffer(intake), turbo }
        motors.set(car.model, cached)
      }
      return cached
    },
  }
}

function control(param: AudioParam, initial: number) {
  param.value = initial
  let last = initial
  return (value: number, now: number, lag: number) => {
    if (value === last) return
    last = value
    param.setTargetAtTime(value, now, lag)
  }
}

// At most two persistent voices: two local drivers, or one driver and the
// nearest rival. Changing view only moves filters and gains.
function voice(output: AudioNode, bank: ReturnType<typeof soundBank>, phase: number) {
  const ctx = output.context
  const stereo = ctx.createStereoPanner()
  const pan = control(stereo.pan, 0)
  const mix = ctx.createGain()
  const gain = control(mix.gain, 0)
  mix.connect(stereo).connect(output)

  function loop(
    buffer: AudioBuffer,
    now: number,
    rate = 1,
    filter?: BiquadFilterType,
    to: AudioNode = mix,
  ) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const pitch = control(source.playbackRate, rate)
    const amp = ctx.createGain()
    const level = control(amp.gain, 0)
    let frequency: ReturnType<typeof control> | undefined
    if (filter) {
      const eq = ctx.createBiquadFilter()
      eq.type = filter
      eq.Q.value = filter === 'lowpass' ? -2 : 0.87
      frequency = control(eq.frequency, 780)
      source.connect(eq).connect(amp)
    } else source.connect(amp)
    amp.connect(to)
    source.start(now, buffer.duration * phase)
    return {
      level,
      pitch,
      frequency,
      end(at: number) {
        level(0, at, 0.009)
        source.onended = () => amp.disconnect()
        source.stop(at + 0.055)
      },
    }
  }

  function startEngine(car: Car, now: number, rate: number) {
    const data = bank.motor(car)
    // The exhaust note sweeps through a fixed body resonance as revs rise.
    const body = ctx.createBiquadFilter()
    body.type = 'peaking'
    body.frequency.value = (car.spec.frontWeight >= 0.47 ? 1060 : 1480) / car.spec.length
    body.Q.value = 1.45
    body.gain.value = 4.2
    body.connect(mix)
    return {
      model: car.model,
      turbo: data.turbo,
      exhaust: loop(data.exhaust, now, rate, 'lowpass', body),
      intake: loop(data.intake, now, rate, 'bandpass'),
    }
  }
  function startRoad(now: number) {
    return {
      wind: loop(bank.air, now, 1, 'lowpass'),
      spray: loop(bank.air, now, 1, 'bandpass'),
      gearbox: loop(bank.gearbox, now),
      slip: loop(bank.slip, now),
      kerb: loop(bank.kerb, now),
      grit: loop(bank.grit, now),
    }
  }
  let road: ReturnType<typeof startRoad> | undefined
  let engine: ReturnType<typeof startEngine> | undefined
  let previous: Car | undefined
  let gear = 0
  let jolt = 0
  let blipEnd = 0
  let loaded = false
  let nextLift = 0
  let nextHit = 0
  const shots = new Set<AudioBufferSourceNode>()
  function play(data: AudioBuffer, now: number, volume: number, rate: number) {
    const sound = ctx.createBufferSource()
    sound.buffer = data
    sound.playbackRate.value = rate
    const amp = ctx.createGain()
    amp.gain.value = volume
    sound.connect(amp).connect(mix)
    shots.add(sound)
    sound.onended = () => {
      shots.delete(sound)
      amp.disconnect()
    }
    sound.start(now)
  }
  return {
    silence(now: number) {
      if (!previous) return
      gain(0, now, 0.009)
      engine?.intake.end(now)
      engine?.exhaust.end(now)
      if (road) for (const part of Object.values(road)) part.end(now)
      engine = undefined
      road = undefined
      for (const shot of shots) shot.stop(now + 0.046)
      shots.clear()
      previous = undefined
    },
    update(
      race: Race,
      car: Car,
      now: number,
      view: CameraMode | 'rival',
      side: number,
      volume: number,
      doppler = 1,
    ) {
      const local = view !== 'rival'
      const same = previous === car
      if (!same) {
        nextLift = nextHit = blipEnd = 0
        loaded = false
      }
      previous = car
      if (same && car.finish === null && local) {
        const cabin = enclosed(car, view)
        if (car.gearIndex !== gear) {
          const down = car.gearIndex < gear
          if (down) blipEnd = now + 0.105
          play(bank.shift, now, cabin ? 0.206 : 0.145, (down ? 0.83 : 1.12) + car.gearIndex * 0.032)
        }
        if (loaded && car.throttle < 0.2) {
          if (now >= nextLift && car.rpm > 0.51 && car.speed > 9) {
            const level = (cabin ? 0.15 : 0.24) * car.rpm
            play(engine?.turbo ? bank.vent : bank.lift, now, level, 0.69 + 0.42 * car.rpm)
            nextLift = now + 0.37
          }
          loaded = false
        }
        const hit = impact(car, jolt)
        if (hit && now >= nextHit) {
          play(bank.impact, now, 0.11 + hit * 0.35, 1.24 - hit * 0.37)
          nextHit = now + 0.14
        }
      }
      if (car.throttle > 0.63) loaded = true
      gear = car.gearIndex
      jolt = car.jolt
      pan(side, now, same ? 0.058 : 0.012)
      gain(volume * (car.finish === null ? 1 : 0.22), now, same ? 0.043 : 0.015)
      const blip = clamp((blipEnd - now) / 0.105, 0, 1)
      const motor = engineMix(car, view, race.elapsed - race.countdown, blip)
      const rate = motor.rate * doppler
      if (engine?.model !== car.model) {
        engine?.intake.end(now)
        engine?.exhaust.end(now)
        engine = startEngine(car, now, rate)
      }
      engine.exhaust.pitch(rate, now, 0.024)
      engine.intake.pitch(rate, now, 0.024)
      engine.exhaust.level(motor.exhaust, now, 0.014)
      engine.intake.level(motor.intake, now, 0.013)
      engine.exhaust.frequency?.(motor.exhaustHz, now, 0.033)
      engine.intake.frequency?.(motor.intakeHz, now, 0.032)
      if (view === 'rival') return
      road ??= startRoad(now)
      const speed = Math.abs(car.speed)
      const surface = roadMix(car, view, race.sky, race.elapsed)
      road.gearbox.level(surface.gearbox, now, 0.028)
      road.gearbox.pitch(0.19 + speed * 0.0143, now, 0.031)
      road.wind.level(surface.wind, now, 0.067)
      road.wind.frequency?.(370 + speed * 6.9, now, 0.12)
      const boost = engine.turbo
        ? car.rpm ** 2 * car.throttle * (enclosed(car, view) ? 0.031 : 0.068)
        : 0
      road.spray.level(surface.spray + boost, now, 0.091)
      road.spray.frequency?.(surface.sprayHz, now, 0.087)
      road.slip.level(surface.slip, now, 0.026)
      road.slip.pitch(surface.slipRate, now, 0.031)
      road.kerb.level(surface.kerb, now, 0.008)
      road.kerb.pitch(Math.max(0.22, speed / 51), now, 0.021)
      road.grit.level(surface.grit, now, 0.012)
      road.grit.pitch(0.43 + speed * 0.012, now, 0.037)
    },
  }
}

export function raceMixer(ctx: BaseAudioContext) {
  const bank = soundBank(ctx)
  const master = ctx.createGain()
  const volume = control(master.gain, 0)
  // A shaper clamps its input to [-1, 1]. Leave room for simultaneous
  // impacts in split screen before applying the soft knee.
  const mix = ctx.createGain()
  const headroom = 3
  mix.gain.value = 1 / headroom
  const limiter = ctx.createWaveShaper()
  const knee = new Float32Array(2049)
  for (let i = 0; i < knee.length; i++) {
    const x = 1.92 * headroom * (i / 1024 - 1)
    knee[i] = (0.88 * x) / Math.sqrt(1 + x * x)
  }
  limiter.curve = knee
  mix.connect(limiter).connect(master).connect(ctx.destination)
  const player = voice(mix, bank, 0)
  let second: ReturnType<typeof voice> | undefined
  let nearby: Car | undefined
  let last: Race | undefined
  let cue = ''
  let signal: OscillatorNode | undefined
  let playing = false
  let finale: AudioBufferSourceNode | undefined

  function beep(now: number, go: boolean) {
    const tone = ctx.createOscillator()
    tone.frequency.value = go ? 1080 : 660
    const amp = ctx.createGain()
    const length = go ? 0.47 : 0.24
    amp.gain.setValueAtTime(0, now)
    amp.gain.linearRampToValueAtTime(0.146, now + 0.008)
    amp.gain.exponentialRampToValueAtTime(0.0001, now + length)
    tone.connect(amp).connect(mix)
    tone.onended = () => {
      if (signal === tone) signal = undefined
      amp.disconnect()
    }
    tone.start(now)
    tone.stop(now + length)
    signal = tone
  }

  return (
    race: Race,
    muted: boolean,
    views: readonly CameraMode[],
    now = ctx.currentTime,
    feed?: Broadcast,
  ) => {
    const active = !muted && (race.phase === 'countdown' || race.phase === 'racing')
    if (playing && (!active || race !== last)) {
      volume(0, now, 0.007)
      signal?.stop(now + 0.038)
      player.silence(now)
      second?.silence(now)
      nearby = undefined
    }
    playing = active
    // The replay image can outlast a photo finish. Mute the engines in
    // results and allow only the remaining cut, never a second start.
    const film = feed?.film?.rate ? feed.film.time : undefined
    const celebrating = !muted && film !== undefined && film < bank.finale.duration
    if (finale && (!celebrating || race !== last)) {
      finale.stop(now)
      finale = undefined
    }
    if (celebrating && !finale) {
      finale = ctx.createBufferSource()
      finale.buffer = bank.finale
      finale.connect(mix)
      finale.start(now, film)
    }
    if (!active) {
      volume(celebrating ? 0.85 : 0, now, 0.012)
      if (celebrating) last = race
      return celebrating
    }
    const next =
      race.phase === 'countdown' ? String(Math.ceil(race.countdown)) : race.elapsed < 0.5 ? 'go' : ''
    if (next && (race !== last || next !== cue)) beep(now, next === 'go')
    cue = next
    last = race
    // After the cut, follow the same on-track engine as the camera.
    // Never pan away from a human still driving in the other half.
    if (feed && !feed.film && feed.pane === undefined) {
      volume(0.82, now, 0.025)
      player.update(race, race.cars[feed.driver], now, 'chase', 0, 1)
      second?.silence(now)
      return true
    }
    const split = race.humans === 2
    volume(split ? 0.71 : 1, now, 0.014)
    player.update(race, race.cars[0], now, views[0], split ? -0.64 : 0, 1)
    if (split) {
      second ??= voice(mix, bank, 0.397)
      second.update(race, race.cars[1], now, views[1], 0.64, 1)
    } else {
      const other = rival(race, nearby)
      nearby = other?.car
      if (other) {
        second ??= voice(mix, bank, 0.397)
        const level = other.gain * (enclosed(race.cars[0], views[0]) ? 0.56 : 1)
        second.update(race, other.car, now, 'rival', other.pan, level, other.doppler)
      } else second?.silence(now)
    }
    return true
  }
}

export function makeSound() {
  let context: AudioContext | undefined
  let update: ReturnType<typeof raceMixer> | undefined
  let enabled = true
  try {
    enabled = localStorage.getItem('apex.sound') !== 'off'
  } catch {
    // A standalone copy may have no storage.
  }
  let sleep: number | undefined
  let racing = false
  let parked = false
  const samples = new Map<MenuCue, AudioBuffer>()
  let menu: { sound: AudioBufferSourceNode; level: GainNode } | undefined
  let last: { name: MenuCue; time: number } | undefined

  function keepAwake() {
    if (sleep === undefined) return
    window.clearTimeout(sleep)
    sleep = undefined
  }
  function rest(delay = 86) {
    if (racing || menu || sleep !== undefined) return
    // Leave time for the output envelope to fade before idling the thread.
    sleep = window.setTimeout(() => {
      sleep = undefined
      if (context?.state === 'running') {
        parked = true
        void context.suspend().catch(() => {})
      }
    }, delay)
  }
  function openContext() {
    if (!enabled || !window.AudioContext) return
    keepAwake()
    if (!context || context.state === 'closed') {
      try {
        context = new AudioContext()
      } catch {
        // The device may have temporarily exhausted its audio sessions.
        return
      }
      parked = false
      menu = undefined
      update = undefined
      racing = false
    }
    return context
  }
  function fade() {
    if (!menu) return
    const { currentTime, state } = menu.sound.context
    if (state === 'running') {
      menu.level.gain.setTargetAtTime(0, currentTime, 0.003)
      menu.sound.stop(currentTime + 0.016)
    } else {
      menu.level.disconnect()
      menu.sound.stop()
    }
    menu = undefined
  }
  // One short voice, outside the paused race bus. Repeated key presses
  // replace a fading hit rather than stacking or queuing a burst.
  function cue(name: MenuCue) {
    if (!enabled || document.hidden) return
    if (
      (name === 'select' || name === 'tick') &&
      last?.name === name &&
      performance.now() - last.time < 65
    )
      return
    const ctx = openContext()
    if (!ctx) return
    const request = { name, time: performance.now() }
    last = request
    const play = () => {
      keepAwake()
      let sample = samples.get(name)
      if (!sample) {
        const data = menuSample(name)
        sample = ctx.createBuffer(1, data.length, sampleRate)
        sample.getChannelData(0).set(data)
        samples.set(name, sample)
      }
      fade()
      const sound = ctx.createBufferSource()
      const level = ctx.createGain()
      sound.buffer = sample
      sound.connect(level).connect(ctx.destination)
      menu = { sound, level }
      sound.onended = () => {
        level.disconnect()
        if (menu?.sound === sound) {
          menu = undefined
          // Keep the device warm between closely spaced menu gestures.
          rest(650)
        }
      }
      sound.start()
    }
    if (ctx.state === 'running') return play()
    // Our own idle suspension is safe to schedule against immediately.
    // Waiting on the JS thread here can miss the entire launch as WebGL
    // prepares the grid. Never queue old taps behind a browser audio lock.
    const waking = parked && ctx.state === 'suspended'
    parked = false
    if (waking) {
      void ctx.resume().catch(() => {
        if (last === request) {
          fade()
          rest()
        }
      })
      play()
    } else {
      void ctx
        .resume()
        .then(() => {
          if (ctx !== context || last !== request || !enabled) return
          if (ctx.state !== 'running' || document.hidden || performance.now() - request.time > 200)
            return rest()
          play()
        })
        .catch(() => rest())
    }
  }
  return {
    cue,
    get enabled() {
      return enabled
    },
    unlock() {
      parked = false
      const ctx = openContext()
      if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {})
    },
    update(race: Race, paused: boolean, views: readonly CameraMode[], feed?: Broadcast) {
      if (!context || context.state === 'closed') return
      // Avoid queuing countdown beeps and transients at a frozen clock
      // during a system interruption. Pause must still close the gates.
      const muted = paused || !enabled
      if (
        !muted &&
        context.state !== 'running' &&
        (race.phase === 'countdown' || race.phase === 'racing')
      )
        return
      // Do not build the full race graph on the first menu gesture.
      if (!update && (muted || race.phase === 'grid')) return rest()
      update ??= raceMixer(context)
      racing = update(race, muted, views, context.currentTime, feed)
      if (racing) keepAwake()
      else rest()
    },
    toggle() {
      enabled = !enabled
      try {
        if (enabled) localStorage.removeItem('apex.sound')
        else localStorage.setItem('apex.sound', 'off')
      } catch {
        // The switch still works in this session.
      }
      if (enabled) cue('confirm')
      else {
        last = undefined
        fade()
        rest()
      }
    },
  }
}
