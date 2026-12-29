import { Vector3 } from 'three'
import type { Circuit } from '../game/circuit.ts'
import type { Conditions } from '../game/setup.ts'

// Unit vectors from the road towards the light. These are shared between the
// sky, road, bodywork and cockpit. Only the camera moves as the driver turns.
const day = new Vector3(-5, 8, 3).normalize()
const dusk = new Vector3(-0.082, 0.178, -1).normalize()
const night = new Vector3(0.244, 0.284, -1).normalize()

// Opt in at the venue boundary. Local lighting works in metres and has no
// track landmarks baked into the shader.
type Venue = Pick<Circuit, 'series' | 'reversed'>
export function localLighting(venue?: Venue) {
  return venue?.series === 'ring'
}

// Low afternoon sunlight travels across the track under the tree crowns.
// A reverse course rotates the scenery by half a turn around the Y axis.
const sun = [new Vector3(-0.51, 0.48, -0.86).normalize(), dusk, night]
const opposite = sun.map(({ x, y, z }) => new Vector3(-x, y, -z))

export function lightDirection(sky: Conditions, venue?: Venue) {
  if (localLighting(venue)) return (venue?.reversed ? opposite : sun)[sky.night ? 2 : sky.dusk ? 1 : 0]
  return sky.night ? night : sky.dusk ? dusk : day
}

// Two slots alternate all the way around a closed circuit. Use an even
// number of equidistant stations so the slots also match across the line,
// on a negative starting grid and while driving backwards.
export function lightInterval(distance: number, length: number, spacing: number) {
  const count = 2 * Math.max(1, Math.round(length / (2 * spacing)))
  const step = length / count
  const laps = distance / length
  const sample = (laps - Math.floor(laps)) * count
  const first = Math.min(count - 1, Math.floor(sample))
  const t = sample - first
  return { first, second: (first + 1) % count, step, blend: t * t * (3 - 2 * t) }
}

// Car paint reads a cubemap of the scene. Recapture it on a change in
// lighting regime, not every physics tick while a shower passes or dries.
export function probeKey(sky: Conditions) {
  const period = sky.night ? 2 : sky.dusk ? 1 : 0
  return period * 3 + (sky.snow ? 2 : Number(sky.rain > 0.5))
}
