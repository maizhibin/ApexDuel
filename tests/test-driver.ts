import { type Circuit, clamp, wrap } from '../src/game/circuit.ts'
import { maxTurnRate } from '../src/game/dynamics.ts'
import type { Car } from '../src/game/race.ts'
import { racingLine } from '../src/game/racing-line.ts'

export function testDriver(c: Circuit) {
  const { path } = racingLine(c)
  return (car: Car, pad = false) => {
    const { distance, speed, yaw, slip, offset, yawRate, steer } = car
    const v = Math.max(speed, 13)
    const look = 0.55 * v
    const ahead = (metres: number) => path[Math.floor(wrap(distance + metres, c.length) / c.step)]
    const target = ahead(look)
    const bend = c.at(distance + speed * 0.24).bend
    // Aim along the direction of travel. In a slide the nose can already
    // point past the apex, so retain some weight on the body heading.
    const heading = yaw + 0.45 * Math.atan2(slip, v)
    const error = (target.offset - offset) / look - heading
    // Anticipate rotation while the rack is still winding back to centre.
    const rotation = yawRate - c.at(distance).bend * speed
    const rate = bend * speed + 4.5 * error - 0.3 * rotation - 0.28 * steer
    const limit = maxTurnRate(speed)
    const demand = rate / limit
    // Leave steering reserve to correct the line on fast sweepers. Lift
    // before running out of lock, but leave all braking decisions to the cues.
    const reserve = 0.56
    let lift = speed > 20 && Math.abs(steer) > reserve
    for (let i = 0; i <= 6 && !lift; i++) lift = ahead(speed * i * 0.2).bend * speed > reserve * limit
    return {
      left: demand < -0.21,
      right: demand > 0.21,
      axis: clamp(demand * (pad ? 1.55 : 1), -1, 1),
      lift,
    }
  }
}
