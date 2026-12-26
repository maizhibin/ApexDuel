import type { CameraMode } from './camera.ts'
import { clamp, wrap } from './circuit.ts'
import type { Car, Player, Race } from './race.ts'

function engine(ctx: AudioContext, output: GainNode, id: Player) {
  const stereo = ctx.createStereoPanner()
  stereo.pan.value = id === 0 ? -0.58 : 0.58
  stereo.connect(output)
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = 1.8
  tone.connect(stereo)
  const motor = ctx.createGain()
  motor.gain.value = 0
  motor.connect(tone)
  const waves = [0.5, 1, 2.01, 3.01].map((ratio, i) => {
    const osc = ctx.createOscillator()
    osc.type = i === 0 ? 'sawtooth' : i === 1 ? 'triangle' : 'sine'
    const gain = ctx.createGain()
    gain.gain.value = [0.19, 0.46, 0.105, 0.048][i]
    osc.connect(gain).connect(motor)
    osc.start()
    return { osc, ratio }
  })
  const transmission = ctx.createOscillator()
  const whine = ctx.createGain()
  whine.gain.value = 0
  transmission.connect(whine).connect(stereo)
  transmission.start()
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  const wind = ctx.createBiquadFilter()
  wind.type = 'lowpass'
  wind.frequency.value = 670
  const air = ctx.createGain()
  air.gain.value = 0
  noise.connect(wind).connect(air).connect(stereo)
  const tyres = ctx.createBiquadFilter()
  tyres.type = 'bandpass'
  tyres.frequency.value = 1470
  tyres.Q.value = 11
  const slip = ctx.createGain()
  slip.gain.value = 0
  noise.connect(tyres).connect(slip).connect(stereo)
  noise.start()
  return (car: Car, load: number, pan: number, attenuation = 1, inside = false, rain = 0, water = 0) => {
    const speed = Math.abs(car.speed)
    const now = ctx.currentTime
    stereo.pan.setTargetAtTime(pan, now, 0.09)
    // Four-stroke firing frequency. Emphasise the lower bank pulse on the V8.
    const firing = (car.rpm * car.spec.redline * car.spec.cylinders) / 120
    const hz = car.spec.cylinders === 8 ? firing * 0.5 : firing
    for (const w of waves) w.osc.frequency.setTargetAtTime(hz * w.ratio, now, 0.047)
    const level = car.finish !== null ? 0.025 : 0.048 + load * 0.081 + speed * 0.0012
    motor.gain.setTargetAtTime(level * attenuation * (car.shift > 0 ? 0.52 : 1), now, 0.052)
    // The closed GT cabin filters wind and high engine harmonics. The open car
    // keeps its wind noise even with the driver camera selected.
    const closed = inside && car.model !== 'formula'
    transmission.frequency.setTargetAtTime(210 + speed * 14.5, now, 0.036)
    whine.gain.setTargetAtTime(
      Math.min(1, speed / 17) * attenuation * (closed ? 0.0085 : 0.002) * (car.shift > 0 ? 0.24 : 1),
      now,
      0.033,
    )
    tone.frequency.setTargetAtTime((470 + load * 420 + hz * 1.3) * (closed ? 0.69 : 1), now, 0.055)
    wind.frequency.setTargetAtTime((closed ? 358 : 670) + rain * (closed ? 245 : 612), now, 0.08)
    air.gain.setTargetAtTime(
      attenuation *
        (speed * (0.0015 + water * 0.0008) +
          0.034 * rain +
          car.jolt ** 3 * 0.62 +
          car.dirt * speed * 0.0035),
      now,
      0.022,
    )
    slip.gain.setTargetAtTime(
      attenuation * clamp(car.skid + Number(car.braking) * 0.55, 0, 1) * speed * 0.0038,
      now,
      0.07,
    )
  }
}

export function makeSound() {
  let context: AudioContext | undefined
  let master: GainNode | undefined
  let engines: ReturnType<typeof engine>[] = []
  let previous = ''
  let enabled = true

  function unlock() {
    if (!enabled || !window.AudioContext) return
    if (!context) {
      context = new AudioContext()
      master = context.createGain()
      master.gain.value = 0
      master.connect(context.destination)
      engines = [engine(context, master, 0), engine(context, master, 1)]
    }
    if (context.state === 'suspended') void context.resume()
  }
  function beep(hz: number, length: number) {
    if (!context || !master) return
    const tone = context.createOscillator()
    tone.frequency.value = hz
    const vol = context.createGain()
    const now = context.currentTime
    vol.gain.setValueAtTime(0, now)
    vol.gain.linearRampToValueAtTime(0.16, now + 0.01)
    vol.gain.exponentialRampToValueAtTime(0.001, now + length)
    tone.connect(vol).connect(master)
    tone.start(now)
    tone.stop(now + length)
  }

  function update(race: Race, paused: boolean, views: readonly CameraMode[]) {
    if (!context || !master) return
    const active = !paused && enabled && ['countdown', 'racing'].includes(race.phase)
    master.gain.setTargetAtTime(active ? 0.69 : 0, context.currentTime, 0.018)
    if (!active) return
    const cue =
      race.phase === 'countdown' ? String(Math.ceil(race.countdown)) : race.elapsed < 0.5 ? 'go' : ''
    if (cue !== previous && cue) beep(cue === 'go' ? 1080 : 660, cue === 'go' ? 0.53 : 0.26)
    previous = cue
    if (race.humans === 2) {
      for (const id of [0, 1] as const)
        engines[id](
          race.cars[id],
          race.cars[id].throttle,
          id === 0 ? -0.58 : 0.58,
          1,
          views[id] === 'cockpit' || views[id] === 'windshield',
          race.sky.rain,
          race.sky.water,
        )
    } else {
      const player = race.cars[0]
      const enclosed = views[0] === 'cockpit' || views[0] === 'windshield'
      engines[0](player, player.throttle, 0, 1, enclosed, race.sky.rain, race.sky.water)
      let closest = race.cars[1] ?? player,
        distance = Infinity
      const length = race.circuit.length
      for (const other of race.cars) {
        if (other.id === 0 || other.finish !== null) continue
        const d = wrap(other.distance - player.distance + length * 0.5, length) - length * 0.5
        const gap = Math.hypot(d, other.offset - player.offset)
        if (gap < distance) {
          distance = gap
          closest = other
        }
      }
      engines[1](
        closest,
        closest.throttle,
        clamp((closest.offset - player.offset) / 6, -0.85, 0.85),
        (enclosed && player.model !== 'formula' ? 0.42 : 0.62) / (1 + distance * 0.083),
      )
    }
  }
  return {
    unlock,
    update,
    toggle: () => {
      enabled = !enabled
      if (enabled) unlock()
      return enabled
    },
  }
}
