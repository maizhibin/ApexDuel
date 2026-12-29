import type { Vehicle } from './vehicles.ts'

// Short, deterministic pressure and contact loops. Web Audio resamples these
// to the device rate, so an offline copy needs neither a decoder nor a worklet.
export const sampleRate = 24000
const tau = Math.PI * 2
const samples = (seconds: number) => new Float32Array(Math.round(seconds * sampleRate))

function noise(seed: number) {
  return () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return seed / 2147483648
  }
}

// Remove DC before pitching the loops down. A common level keeps the mix
// comparable between layouts, even with deliberately uneven bank pulses.
function level(data: Float32Array, fade = 0) {
  let sum = 0
  let energy = 0
  for (let i = 0; i < data.length; i++) {
    if (fade) data[i] *= Math.min(1, i / fade, (data.length - i - 1) / fade)
    sum += data[i]
    energy += data[i] ** 2
  }
  const mean = sum / data.length
  const gain = 0.2 / Math.sqrt(energy / data.length - mean ** 2)
  for (let i = 0; i < data.length; i++) data[i] = (data[i] - mean) * gain
  return data
}

export function combustion(spec: Vehicle) {
  const { cylinders, redline, engine } = spec
  const turbo = engine.includes('涡轮')
  const boxer = engine.includes('水平对置')
  const inline = engine.includes('直列')
  // Approximate unequal collector lengths. A front-engined V8 has an
  // irregular left/right firing order, the high-revving mid-engine V8 a
  // shorter, alternating exhaust. These are voicings for the game.
  const cross = cylinders === 8 && spec.frontWeight >= 0.47
  const banks = cross ? '01101001' : boxer ? '001011' : '01'
  const spread = cross ? 0.34 : inline ? 0.25 : boxer ? 0.29 : cylinders === 10 ? 0.22 : 0.17
  const random = noise(redline * 31 + Math.round(spec.length * 1000))
  const cycles = 41
  const count = cycles * cylinders
  const left = samples((120 * cycles) / redline)
  const right = new Float32Array(left.length)
  const intake = new Float32Array(left.length)
  const period = left.length / count
  // Evaluate the expensive pressure curves just once per cylinder, including
  // on a mid-race change of the nearest audible rival.
  const span = Math.ceil(period * 3.4)
  const pulses = Array.from({ length: cylinders }, (_, i) => {
    const bank = Number(banks[i % banks.length])
    const trim = random()
    const width = (turbo ? 0.25 : 0.174) + 0.036 * trim
    const blow = new Float32Array(span)
    const body = new Float32Array(span)
    const valve = new Float32Array(span)
    for (let k = 0; k < span; k++) {
      const t = k / period
      blow[k] = (1 - Math.exp(-t * 42)) * Math.exp(-t / width)
      body[k] = Math.sin(tau * t * (cross ? 0.35 : 0.39)) * Math.exp(-t * 1.21)
      valve[k] = Math.sin(tau * t * (bank ? 2.9 : 2.27))
    }
    return { bank, trim, blow, body, valve }
  })

  // Each four-stroke cycle covers 720 crank degrees. Superpose the initial
  // blow-down, the returning pressure wave and an earlier intake pulse. Wrap
  // the tails across the loop boundary to keep the crank phase continuous.
  for (let i = 0; i < count; i++) {
    const { bank, trim, blow, body, valve } = pulses[i % cylinders]
    const force = 1 + 0.23 * trim + 0.38 * random()
    const delay = spread * bank + 0.088 * trim + (cross || redline > 12000 ? 0.071 : 0.11) * random()
    const start = Math.round((i + delay) * period)
    const echoDelay = Math.round(period * (1.31 + spec.frontWeight + 0.19 * bank))
    const valveDelay = Math.round(period * (0.5 - delay * 0.73))
    let hiss = 0
    for (let k = 0; k < span; k++) {
      const p = (start + k + left.length) % left.length
      const pulse = blow[k]
      hiss += 0.114 * (random() - hiss)
      const pressure = force * ((1 + 1.26 * hiss) * pulse + 0.38 * body[k])
      const echo = force * (turbo ? 0.26 : 0.42) * pulse
      // Each collector is louder on its own side. Keep the main signal
      // in phase so the engine survives mono playback on a phone.
      left[p] += pressure * (bank ? 0.66 : 1)
      right[p] += pressure * (bank ? 1 : 0.66)
      left[(p + echoDelay) % left.length] -= echo
      right[(p + echoDelay + 5) % right.length] -= echo
      intake[(p + valveDelay) % intake.length] += force * pulse * (valve[k] + 1.44 * random() + 2 * hiss)
    }
  }
  return { exhaust: [level(left), level(right)], intake: level(intake), turbo }
}

// Narrow, slightly irregular gear mesh audible through the seat. Its
// pitch follows wheel speed rather than jumping with the crank on shifts.
function gearbox() {
  const data = samples(1.17)
  const random = noise(70217)
  let phase = 0
  let lash = 0
  for (let i = 0; i < data.length; i++) {
    lash = lash * 0.994 + 0.002 * random()
    phase += (tau * 1180 * (1 + lash + 0.13 * random())) / sampleRate
    data[i] = Math.sin(phase) + 0.37 * Math.sin(phase * 1.96) + 0.24 * random()
  }
  return level(data, 90)
}

// A broad noise bed feeds the aero and spray filters. Use independent left
// and right streams, with slow gusts and a little grain in the upper bands.
function airflow(seed: number) {
  const data = samples(2.71)
  const random = noise(seed)
  let low = 0
  let gust = 0
  for (let i = 0; i < data.length; i++) {
    const white = random()
    low += 0.065 * (white - low)
    gust = gust * 0.999 + 0.006 * random()
    data[i] = (0.22 * white + low) * (1 + gust)
  }
  return level(data, 48)
}

// Rubber alternates between sticking and sliding. A drifting resonance
// keeps a long power slide from sounding like a steady sine wave.
function rubber() {
  const data = samples(1.89)
  const random = noise(8961)
  let pitch = 0
  let phase = 0
  let grain = 0
  for (let i = 0; i < data.length; i++) {
    pitch = pitch * 0.997 + 0.0041 * random()
    phase += (tau * 930 * (1 + pitch + 0.038 * random())) / sampleRate
    grain += 0.31 * (random() - grain)
    data[i] = (Math.sin(phase) + 0.28 * Math.sin(phase * 1.89)) * (0.54 + grain * 0.78) + 0.55 * grain
  }
  return level(data, 120)
}

// A passing rush at the first cut and three distant shells. The noise
// streams and the short interaural delays keep the reports off centre.
export function finishEffects(side: -1 | 1) {
  const data = samples(3.4)
  const rand = noise(side === -1 ? 59766 : 20103)
  let air = 0
  let bass = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / sampleRate
    const offset = t - (0.68 + 0.074 * side)
    const pressure = 1 / (1 + 45 * offset * offset)
    const gust = 1 / (1 + 3.6 * (t - 1.8) ** 2)
    const white = rand()
    air += (0.09 + pressure * 0.22) * (white - air)
    bass += 0.026 * (air - bass)
    data[i] = (air + 2 * bass) * (0.22 * pressure + 0.068 * gust)
  }
  for (const [start, pan, pitch] of [
    [1.48, -0.65, 88],
    [1.65, 0.65, 117],
    [1.83, 0, 64],
  ]) {
    const index = Math.floor((start + 0.02 - 0.012 * pan * side) * sampleRate)
    let smoke = 0
    for (let i = index; i < data.length; i++) {
      const t = (i - index) / sampleRate
      const noise = rand()
      smoke += 0.045 * (noise - smoke)
      const crack = noise * Math.exp(-44 * t) * 0.22
      const boom = Math.sin(tau * pitch * (t * 0.65 + 0.014 * (1 - Math.exp(-34 * t))))
      const tail = 0.65 * smoke * Math.exp(-4.8 * t) + 0.14 * boom * Math.exp(-14 * t)
      data[i] += (crack + tail) * (1 + pan * side) * Math.min(1, 550 * t)
    }
  }
  for (let i = 0; i < data.length; i++) data[i] *= Math.min(1, i / 720, (data.length - i - 1) / 8500)
  return data
}

function panelHits(random: () => number) {
  // Damped panel resonance, a sharp attack and a noise tail. Build these
  // once and vary the pitch and weight of each hit at playback.
  return (data: Float32Array, start: number, hz: number, decay: number, grit: number, gain = 1) => {
    const first = Math.round(start * sampleRate)
    const last = Math.min(data.length, first + 6 * decay * sampleRate)
    const fade = Math.exp(-1 / (decay * sampleRate))
    let env = 1
    let low = 0
    for (let i = first; i < last; i++) {
      const t = (i - first) / sampleRate
      const white = random()
      low += 0.17 * (white - low)
      const ring = Math.sin(tau * hz * t * (1 + 0.75 * env))
      data[i] += gain * env * Math.min(1, t * 1560) * (ring * 0.57 + (low + 0.32 * white) * grit)
      env *= fade
    }
  }
}

export type MenuCue = 'tick' | 'select' | 'forward' | 'back' | 'confirm' | 'start'

// A rotary detent, a heavier switch, and a two-stage mechanical latch.
// Keep the short menu sounds independent of the engine and surface loops.
export function menuSample(cue: MenuCue) {
  const random = noise(71541)
  const hit = panelHits(random)
  const duration = { tick: 0.044, select: 0.09, forward: 0.18, back: 0.14, confirm: 0.16, start: 0.26 }
  const data = samples(duration[cue])
  if (cue === 'tick') {
    hit(data, 0, 835, 0.005, 0.54, 0.14)
    hit(data, 0.006, 355, 0.006, 0.19, 0.1)
  } else if (cue === 'select') {
    hit(data, 0, 1180, 0.004, 0.55, 0.17)
    hit(data, 0.009, 310, 0.013, 0.27, 0.26)
    hit(data, 0.011, 690, 0.01, 0.1, 0.085)
  } else if (cue === 'confirm') {
    hit(data, 0, 510, 0.009, 0.32, 0.19)
    hit(data, 0.045, 172, 0.019, 0.23, 0.32)
    hit(data, 0.047, 967, 0.014, 0.35, 0.16)
  } else {
    // A short, filtered pneumatic sweep. Flip the pressure envelope for
    // Back. Start releases a deeper catch under the countdown.
    const back = cue === 'back'
    const start = cue === 'start'
    hit(data, 0, back ? 536 : 720, 0.007, 0.42, 0.18)
    hit(
      data,
      back ? 0.016 : 0.04,
      start ? 93 : back ? 176 : 286,
      start ? 0.034 : 0.017,
      0.21,
      start ? 0.35 : 0.26,
    )
    if (start) hit(data, 0.051, 395, 0.022, 0.45, 0.2)
    else if (!back) hit(data, 0.043, 1130, 0.011, 0.18, 0.13)
    let air = 0
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const x = i / (data.length - 1)
      const u = back ? 1 - x : x
      air += (0.075 + 0.2 * u) * (random() - air)
      low += 0.045 * (air - low)
      data[i] += (air - low) * (start ? 0.245 : back ? 0.078 : 0.115) * 16 * u * (1 - u) ** 3
    }
  }
  return data
}

export function effects() {
  const random = noise(154013)
  const knock = panelHits(random)
  const shift = samples(0.16)
  knock(shift, 0, 168, 0.017, 1.3)
  knock(shift, 0.022, 88, 0.019, 0.55, 0.75)
  knock(shift, 0.051, 64, 0.018, 0.95, 0.63)
  const impact = samples(0.42)
  knock(impact, 0, 57, 0.065, 1.4)
  knock(impact, 0.016, 238, 0.038, 1.5, 0.52)
  knock(impact, 0.083, 93, 0.045, 1.7, 0.42)
  knock(impact, 0.149, 353, 0.027, 1.2, 0.21)
  const lift = samples(0.29)
  knock(lift, 0.009, 81, 0.028, 0.65)
  knock(lift, 0.071, 124, 0.012, 1.05, 0.54)
  knock(lift, 0.145, 104, 0.023, 0.88, 0.42)
  const vent = samples(0.32)
  let high = 0
  let low = 0
  for (let i = 0; i < vent.length; i++) {
    const t = i / sampleRate
    high += (0.6 - t) * (random() - high)
    low += 0.21 * (high - low)
    vent[i] = (high - low) * (1 - Math.exp(-t * 85)) * Math.exp(-t * 11) + (lift[i] ?? 0) * 0.29
  }
  // 20 painted kerb panels per second at 51 m/s, with a second axle hit.
  const kerb = samples(0.85)
  for (let i = 0; i < 17; i++) {
    knock(kerb, i / 20, 93, 0.008, 0.66, 1 + random() * 0.19)
    knock(kerb, i / 20 + 0.012, 118, 0.006, 0.75, 0.46)
  }
  const grit = samples(1.71)
  for (let i = 0; i < 200; i++) {
    knock(grit, Math.abs(random()) * 1.68, 190 + 107 * random(), 0.006, 1.4, random())
  }
  return {
    air: [airflow(9137), airflow(3991)],
    gearbox: gearbox(),
    slip: rubber(),
    kerb: level(kerb),
    grit: level(grit, 64),
    shift,
    impact,
    lift,
    vent,
  }
}
