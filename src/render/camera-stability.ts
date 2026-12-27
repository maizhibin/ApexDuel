import { type CameraMode, defaultStability } from '../game/camera.ts'
import { type Car, timeStep } from '../game/race.ts'

export const directCamera = { yaw: 0, sway: 1 }

// Each live pane owns its history. Only the automatic heading is damped.
// A stick pan or rear cut is applied afterwards and never enters the filter.
export function cameraStabilizer() {
  const camera = { ...directCamera }
  let driver: Car | undefined
  let street: Car['street']
  let mount: CameraMode | undefined
  let lag = 0
  let previous = 0
  let time = 0
  return (car: Car, elapsed: number, heading: number, mode: CameraMode, stability: number) => {
    const dt = elapsed - time
    // Heading is the chassis direction in world space. A change of road
    // tangent, including a lap seam, must never steer the camera by itself.
    const turn = Math.atan2(Math.sin(heading - previous), Math.cos(heading - previous))
    if (
      driver !== car ||
      street !== car.street ||
      mount !== mode ||
      stability === 0 ||
      dt < 0 ||
      dt > 0.25 + timeStep
    ) {
      lag = 0
    } else if (dt > 0) {
      // Small corrections barely move the horizon. Increase follow speed
      // smoothly as the angular gap grows in a corner or a spin. The short
      // first-person mounts need a tighter bound than the chase boom.
      const chase = mode === 'chase'
      // Vary follow speed across the whole slider. A gain-only blend
      // can amplify a correction as the delayed and direct views cross.
      const response = (100 - stability) / (100 - defaultStability)
      const rate = chase ? 2.8 + 1.7 * response : 3.8 + 2.8 * response
      const catchUp = chase ? 400 + 500 * response : 1200 + 1200 * response
      // Subdivide a slow frame and sample each turn at its midpoint so
      // steering response is independent of display refresh rate.
      const steps = Math.max(1, Math.round(dt / timeStep))
      const halfTurn = turn / (2 * steps)
      for (let i = 0; i < steps; i++) {
        const gap = lag - halfTurn
        lag = gap * Math.exp(-(rate + catchUp * gap * gap) * (dt / steps)) - halfTurn
      }
    }
    driver = car
    street = car.street
    mount = mode
    previous = heading
    time = elapsed
    camera.yaw = lag * Math.min(1, stability / defaultStability)
    camera.sway = 1 - stability / 100
    return camera
  }
}
