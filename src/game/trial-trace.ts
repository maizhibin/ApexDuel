import { clamp, mix } from './circuit.ts'
import type { Car } from './race.ts'

export type Mark = { time: number; trace?: string }

export type Pose = Pick<Car, 'distance' | 'offset' | 'yaw' | 'rack' | 'braking'>
export type Frame = Pose & { progress: number }
export const hz = 12
const legacyBytes = 8
const wideBytes = 11
const widePrefix = '2:'
export const limit = 24 * 60 * hz

export function frame(car: Pose, previous: number): Frame {
  const { distance, offset, yaw, rack, braking } = car
  return { distance, offset, yaw, rack, braking, progress: Math.max(previous, distance) }
}

// Uniform 12 Hz samples plus an exact final crossing. Distances are in track
// coordinates so the same recording works on hills and in a reversed world.
export function encode(frames: Frame[]) {
  // Keep compact saves for ordinary laps. Full turns need continuous angles
  // at the original precision, including when a sector begins mid-turn.
  const wide = frames.some((f) => Math.abs(f.yaw) > 0.5)
  const bytes = wide ? wideBytes : legacyBytes
  const data = new DataView(new ArrayBuffer(frames.length * bytes))
  for (const [i, f] of frames.entries()) {
    const p = i * bytes
    data.setInt32(p, Math.round(f.distance * 50))
    data.setInt16(p + 4, Math.round(f.offset * 100))
    if (wide) data.setInt32(p + 6, Math.round(f.yaw * 220))
    else data.setInt8(p + 6, Math.round(f.yaw * 220))
    data.setUint8(p + bytes - 1, (Math.round(f.rack * 84) + 64) | (f.braking ? 128 : 0))
  }
  const raw = new Uint8Array(data.buffer)
  let result = ''
  for (let i = 0; i < raw.length; i += 8192) result += String.fromCharCode(...raw.subarray(i, i + 8192))
  return (wide ? widePrefix : '') + btoa(result)
}

export function decode(record: Mark, length: number, start = 0) {
  if (!record.trace) return
  try {
    const wide = record.trace.startsWith(widePrefix)
    const bytes = wide ? wideBytes : legacyBytes
    const prefix = wide ? widePrefix.length : 0
    if (record.trace.length > prefix + Math.ceil((limit * bytes) / 3) * 4) return
    const raw = atob(record.trace.slice(prefix))
    const size = raw.length / bytes
    if (
      !Number.isInteger(size) ||
      size < 2 ||
      size > limit ||
      Math.abs((size - 1) / hz - record.time) > 1 / hz + 0.001
    )
      return
    const data = new DataView(Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer)
    const frames: Frame[] = []
    let progress = -Infinity
    for (let p = 0; p < data.byteLength; p += bytes) {
      const distance = data.getInt32(p) / 50
      const offset = data.getInt16(p + 4) / 100
      // Aremberg and other runoffs extend well beyond the normal barriers.
      if (distance > length + 0.02 || Math.abs(offset) > 20) return
      const yaw = (wide ? data.getInt32(p + 6) : data.getInt8(p + 6)) / 220
      const b = data.getUint8(p + bytes - 1)
      const rack = ((b & 127) - 64) / 84
      progress = Math.max(progress, distance)
      frames.push({ distance, offset, yaw, rack, braking: !!(b & 128), progress })
    }
    if (start > 0 && Math.abs(frames[0].distance - start) > 0.02) return
    if (Math.abs(length - frames[size - 1].distance) < 0.02) return frames
  } catch {
    // A damaged recording must not prevent the next race from starting.
  }
}

// At the same position compare elapsed time to the earliest matching pass
// in the record. The ghost itself still shows any reverse travel faithfully.
export function splitDelta(reference: Frame[], best: Mark, distance: number, elapsed: number) {
  let lo = 0
  let hi = reference.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (reference[mid].progress < distance) lo = mid
    else hi = mid
  }
  const low = reference[lo].progress
  const t = clamp((distance - low) / Math.max(0.001, reference[hi].progress - low), 0, 1)
  const end = hi === reference.length - 1 ? best.time : hi / hz
  return elapsed - mix(lo / hz, end, t)
}

export function playback(reference: Frame[], best: Mark, elapsed: number): Pose {
  const i = Math.min(reference.length - 2, Math.floor(elapsed * hz))
  const a = reference[i]
  const b = reference[i + 1]
  const end = i + 2 === reference.length ? best.time : (i + 1) / hz
  const t = clamp((elapsed - i / hz) / Math.max(end - i / hz, 1e-9), 0, 1)
  return {
    distance: mix(a.distance, b.distance, t),
    offset: mix(a.offset, b.offset, t),
    yaw: mix(a.yaw, b.yaw, t),
    rack: mix(a.rack, b.rack, t),
    braking: t < 0.5 ? a.braking : b.braking,
  }
}

// Split traces have their own time origin. Both traces sample the same
// continuous motion, even when the sector line falls between physics ticks.
export function sample(
  frames: Frame[],
  previous: Pose,
  car: Pose,
  base: number,
  elapsed: number,
  dt: number,
  end?: Pose,
) {
  if (frames.length >= limit) return
  const tick = frames.length / hz
  if (tick <= elapsed + dt + 1e-9 && (!end || tick < elapsed + dt - 1e-9)) {
    const t = clamp((tick - elapsed) / Math.max(dt, 1e-9), 0, 1)
    const pose = interpolate(previous, car, t)
    pose.distance -= base
    frames.push(frame(pose, frames[frames.length - 1].progress))
  }
  if (end && frames.length < limit) frames.push(frame(end, frames[frames.length - 1].progress))
}

export function interpolate(a: Pose, b: Pose, t: number): Pose {
  return {
    distance: mix(a.distance, b.distance, t),
    offset: mix(a.offset, b.offset, t),
    yaw: mix(a.yaw, b.yaw, t),
    rack: mix(a.rack, b.rack, t),
    braking: t < 0.5 ? a.braking : b.braking,
  }
}
