import { Vector3 } from 'three'
import type { Conditions } from '../game/setup.ts'

// Unit vectors from the road towards the light. These are shared between the
// sky, road, bodywork and cockpit. Only the camera moves as the driver turns.
const day = new Vector3(-5, 8, 3).normalize()
const dusk = new Vector3(-0.082, 0.178, -1).normalize()
const night = new Vector3(0.244, 0.284, -1).normalize()

export function lightDirection(sky: Conditions) {
  return sky.night ? night : sky.dusk ? dusk : day
}

// Car paint reads a cubemap of the scene. Recapture it on a change in
// lighting regime, not every physics tick while a shower passes or dries.
export function probeKey(sky: Conditions) {
  const period = sky.night ? 2 : sky.dusk ? 1 : 0
  return period * 3 + (sky.snow ? 2 : Number(sky.rain > 0.5))
}
