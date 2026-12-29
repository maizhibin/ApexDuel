import type { Page } from '@playwright/test'
import { type Circuit, circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import {
  type Car,
  type Controls,
  grace,
  idleControls,
  makeRace,
  type Race,
  stepRace,
  timeStep,
} from '../src/game/race.ts'
import { defaults, type Rules } from '../src/game/vehicles.ts'

const keys = [
  { gas: 'w', brake: 's', left: 'a', right: 'd' },
  { gas: 'ArrowUp', brake: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' },
]

// Try a short key press followed by coasting the wheel back to centre.
// Aim for separate lanes half a second ahead so the drivers can pass.
function steer(track: Circuit, car: Car, input: Controls) {
  const lane = car.id === 0 ? -2 : 2
  let best = Infinity
  for (const direction of [0, -1, 1]) {
    const copy = { ...car }
    const attempt = { ...input, left: direction < 0, right: direction > 0 }
    for (let tick = 0; tick < 60; tick++) {
      if (tick === 15) attempt.left = attempt.right = false
      drive(track, copy, attempt, timeStep)
    }
    const error = Math.abs(copy.offset - lane + 7 * copy.yaw)
    if (error < best) {
      best = error
      input.left = direction < 0
      input.right = direction > 0
    }
  }
}

export function keyboardLap(page: Page, mode: Rules['mode'], opponents: 0 | 4 | 5 = 0) {
  const race = makeRace(circuits[1], 1, {
    ...defaults,
    mode,
    difficulty: 'hard',
    duelOpponents: opponents === 4 ? 4 : 0,
    opponents: 5,
  })
  return keyboardRace(page, race)
}

// Mirror the fixed physics clock in Node. Only real keyboard events and
// elapsed time reach the page, which scores and stores its own results.
export function keyboardRace(
  page: Page,
  race: Race,
  straightSpeed: number | readonly [number, number] = 34,
) {
  const track = race.circuit
  race.phase = 'countdown'
  const inputs = [idleControls(), idleControls()] as const
  // Match the default local drivers, including the release assist.
  for (const input of inputs) input.headingAssist = true
  const held = new Set<string>()
  async function press(next: Set<string>) {
    for (const key of held) if (!next.has(key)) await page.keyboard.up(key)
    for (const key of next) if (!held.has(key)) await page.keyboard.down(key)
    held.clear()
    for (const key of next) held.add(key)
  }
  return {
    race,
    async driveUntil(done: () => boolean, arrows = false) {
      // A leader can reach the stripe just before the driving budget
      // expires. Keep ticking the field through its full closing window.
      while (
        !done() &&
        race.phase !== 'finished' &&
        race.elapsed < 90 + (race.firstFinish === null ? 0 : grace)
      ) {
        const next = new Set<string>()
        for (let i = 0; i < race.humans; i++) {
          const car = race.cars[i]
          const input = inputs[i]
          const trial = race.trial
          // Push in the middle of the flying lap, then protect the first
          // lap's faster final sector by braking on the return straight.
          const last = trial?.splits.length === 2
          const bend = Math.abs(track.at(car.distance + 28).bend)
          const target = typeof straightSpeed === 'number' ? straightSpeed : straightSpeed[i]
          const speed = bend > 0.013 ? 24 : trial?.completed ? (last ? 33 : 38) : last ? 38 : target
          input.gas = car.speed < speed
          input.brake = car.speed > speed + 1
          if (race.elapsed >= 2 && car.finish === null) steer(track, car, input)
          const bindings = keys[arrows ? 1 : i]
          for (const key of ['gas', 'brake', 'left', 'right'] as const)
            if (input[key]) next.add(bindings[key])
        }
        await press(next)
        await page.clock.fastForward(125)
        for (let tick = 0; tick < 15; tick++) stepRace(race, inputs)
      }
    },
    release: () => press(new Set()),
  }
}
