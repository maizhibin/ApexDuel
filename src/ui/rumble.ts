import { clamp } from '../game/circuit.ts'
import type { Car } from '../game/race.ts'

type Motor = Pick<GamepadHapticActuator, 'playEffect' | 'reset'> & { effects?: readonly string[] }
const unit = (value: number) => clamp(value, 0, 1)

// One short pulse at a time. Keep the two triggers directional and mix the
// same cues into the grips on pads which only have eccentric mass motors.
export function roadFeel(car: Car, level: number) {
  const speed = unit(Math.abs(car.speed) / 9)
  const bump = car.jolt
  const loose = car.dirt * speed
  const skid = unit((car.skid - 0.12) / 0.88) * speed
  const shift = car.shift > 0 && (car.kit.manual || car.throttle > 0.45) ? 0.23 : 0
  const brake = Math.max(car.abs, car.frontLock, car.rearLock) * speed
  const drive = unit(Math.max(car.wheelspin, (car.tc - 0.06) * 1.6 + car.throttle * skid * 0.42)) * speed
  const strength = unit(level / 100)
  return {
    strongMagnitude: strength * unit(bump + 0.25 * loose + shift + 0.2 * brake),
    weakMagnitude: strength * unit(0.53 * skid + 0.3 * loose + 0.36 * brake + 0.28 * drive + bump * 0.5),
    leftTrigger: strength * brake * 0.86,
    rightTrigger: strength * drive * 0.76,
  }
}

export function feedback(motor?: Motor) {
  const supported = !!motor?.playEffect
  let triggers = !!motor?.effects?.includes('trigger-rumble')
  let next = 0
  let playing = false
  let failed = false
  async function pulse(effect: GamepadEffectParameters) {
    if (!motor || !supported || failed) return false
    playing = true
    const useTriggers = triggers && (effect.leftTrigger || effect.rightTrigger)
    try {
      await motor.playEffect(useTriggers ? 'trigger-rumble' : 'dual-rumble', effect)
      return true
    } catch {
      // Some OS drivers advertise an actuator but reject individual effects.
      if (useTriggers) triggers = false
      else failed = true
      return false
    }
  }
  function stop() {
    if (!playing) return
    playing = false
    next = 0
    try {
      void motor?.reset?.()?.catch(() => {})
    } catch {
      // Disconnects can invalidate a motor synchronously.
    }
  }
  return {
    stop,
    get available() {
      return supported && !failed
    },
    test(level: number) {
      const scale = unit(level / 100)
      return pulse({
        duration: 160,
        strongMagnitude: scale * 0.48,
        weakMagnitude: scale * 0.7,
        leftTrigger: scale * 0.4,
        rightTrigger: scale * 0.4,
      })
    },
    update(car: Car, level: number, now: number) {
      if (!level || !supported || failed || car.finish !== null) return stop()
      if (now < next) return
      const effect = roadFeel(car, level)
      if (
        Math.max(effect.strongMagnitude, effect.weakMagnitude, effect.leftTrigger, effect.rightTrigger) <
        0.012
      )
        return stop()
      // Give each pulse time to complete. Replacing an in-flight effect
      // continuously turns the individual road cues into a constant buzz.
      const impact = car.jolt > 0.3
      const abs = car.abs > 0.1
      const duration = impact ? 78 : abs ? 32 : car.shift > 0 ? 42 : 35
      next = now + (impact ? 124 : abs ? 68 : car.tc > 0.1 ? 100 : 83)
      void pulse({ duration, ...effect })
    },
  }
}
