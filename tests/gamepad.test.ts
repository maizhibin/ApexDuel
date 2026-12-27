import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuits } from '../src/game/circuit.ts'
import {
  buttons,
  calibration,
  drivingInput,
  layoutFits,
  readPad,
  settingsFor,
  shapeStick,
  standard,
  steps,
} from '../src/game/gamepad.ts'
import { makeRace } from '../src/game/race.ts'
import { feedback, roadFeel } from '../src/ui/rumble.ts'

const button = (value: number) => ({ value, pressed: value >= 0.5, touched: !!value })
const hardware = () => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => button(0)) })
const normal = settingsFor()

test('driving preferences accept old saves and keep an explicit choice over reduced motion', () => {
  const legacy = { mode: 'keyboard', dead: 12 } as const
  assert.deepEqual(settingsFor(legacy), { ...normal, ...legacy })
  assert.equal(settingsFor(legacy, true).stability, 100)
  const prefs = settingsFor({ driving: 'simulation', stability: 0 }, true)
  assert.equal(prefs.driving, 'simulation')
  assert.equal(prefs.stability, 0)
  assert.equal(settingsFor({ stability: NaN }).stability, 65)
  assert.equal(settingsFor({ stability: 72.6 }).stability, 73)
  assert.equal(settingsFor({ stability: -5 }).stability, 0)
  assert.equal(settingsFor({ stability: 115 }).stability, 100)
  assert.deepEqual(settingsFor(JSON.parse('{"driving":"other","stability":"low"}')), normal)
})

test('standard mapping keeps analog triggers independent, brake wins and the stick has full travel', () => {
  const pad = hardware()
  pad.axes[0] = -0.45
  pad.buttons[7] = button(0.33)
  pad.buttons[3] = button(1)
  const read = () => readPad(pad, standard, normal)
  const a = read()
  assert.ok(a.axis < -0.2 && a.axis > -0.45)
  assert.ok(a.gas > 0.3 && a.gas < 0.33 && a.brake === 0)
  assert.equal(a.held, 1 << buttons.camera)
  assert.equal(drivingInput(a, true).pedal, a.gas)
  pad.buttons[6] = button(0.2)
  const b = read()
  assert.ok(b.brake > 0.15 && b.gas === a.gas)
  const input = drivingInput(b, true)
  assert.equal(input.pedal, -b.brake)
  assert.ok(input.blockReverse && input.brake && !input.gas && input.left)
  pad.buttons[15] = button(1)
  assert.equal(drivingInput(read(), true).axis, 1)
  assert.equal(drivingInput(read(), false).axis, a.axis)
  pad.buttons[7] = button(0.029)
  pad.buttons[6] = button(0.03)
  pad.axes[0] = 0.079
  const idle = read()
  assert.deepEqual([idle.gas, idle.brake, idle.axis], [0, 0, 0])
})

test('standard and calibrated camera keys accept positive pressure without treating a touch as a press', () => {
  for (const keys of [buttons, { camera: 16, previous: 17 }]) {
    const pad = hardware()
    const index = keys.camera
    const held = (previous = 0) => readPad(pad, { ...standard, keys }, normal, previous).held
    pad.buttons[index] = { value: 0.14, touched: true, pressed: false }
    assert.equal(held(), 0)
    pad.buttons[index].value = 0.72
    assert.equal(held(), 1 << buttons.camera)
    pad.buttons[index].value = 0.33
    assert.equal(held(1 << buttons.camera), 1 << buttons.camera)
    assert.equal(held(), 0)
    pad.buttons[index] = button(0)
    assert.equal(held(1 << buttons.camera), 0)
    pad.buttons[keys.previous].pressed = true
    assert.equal(held(), 1 << buttons.previous)
  }
})

test('stick curves are continuous after the dead zone and symmetrical at every setting', () => {
  for (const dead of [0, 8, 30])
    for (const feel of [0, 55, 100]) {
      const s = settingsFor({ dead, feel })
      let last = 0
      for (let i = 0; i <= 100; i++) {
        const a = shapeStick(i / 100, s)
        assert.ok(a >= last && a - last < 0.034)
        assert.equal(a, Math.abs(shapeStick(-i / 100, s)))
        if (i <= dead) assert.equal(a, 0)
        if (i >= 98) assert.equal(a, 1)
        last = a
      }
    }
  assert.ok(shapeStick(0.4, settingsFor({ feel: 100 })) > shapeStick(0.4, settingsFor({ feel: 10 })))
  assert.equal(shapeStick(Number.NaN, normal), 0)
  assert.deepEqual(settingsFor({ dead: 100, trigger: -6, feel: NaN, vibration: 280 }), {
    mode: 'auto',
    driving: 'arcade',
    stability: 65,
    dead: 30,
    trigger: 0,
    feel: 55,
    vibration: 100,
  })
})

test('raw calibration recognises independent trigger axes, shared axes, inverted sticks and buttons', () => {
  for (const type of ['separate', 'shared', 'buttons']) {
    const pad = hardware()
    if (type === 'separate') {
      pad.axes[1] = 1
      pad.axes[3] = -1
    }
    const wizard = calibration(pad)
    const sample = () => wizard.sample(pad)
    sample()
    pad.axes[2] = -1
    sample()
    sample()
    assert.equal(wizard.status().step, 1)
    pad.axes[2] = 0
    sample()
    const press = (gas: boolean, value: number) => {
      if (type === 'buttons') pad.buttons[gas ? 1 : 3] = button(value)
      else if (type === 'shared') pad.axes[1] = (gas ? 1 : -1) * value
      else pad.axes[gas ? 1 : 3] = (gas ? 1 : -1) * (1 - 2 * value)
    }
    for (const gas of [true, false]) {
      press(gas, 1)
      sample()
      press(gas, 0)
      sample()
    }
    assert.ok(wizard.status().optional)
    pad.buttons[6] = button(1)
    sample()
    pad.buttons[6] = button(0)
    sample()
    for (let i = 4; i < steps.length; i++) wizard.skip()
    const saved = sample()
    assert.ok(saved && layoutFits(saved, pad))
    pad.axes[2] = -0.98
    press(true, 0.48)
    const right = readPad(pad, saved, normal)
    assert.equal(right.axis, 1)
    assert.ok(right.gas > 0.4 && right.gas < 0.5 && right.brake === 0)
    press(true, 0)
    press(false, 0.8)
    pad.buttons[6] = button(1)
    const left = readPad(pad, saved, normal)
    assert.ok(left.brake > 0.7 && left.gas === 0)
    assert.equal(left.held, 1 << buttons.menu)
    assert.equal(layoutFits({ ...saved, gas: { button: 20 } }, pad), false)
  }
})

test('controller feedback separates front braking, wheelspin and impact cues, and stops on pause', async () => {
  const car = makeRace(circuits[0], 1).cars[0]
  car.speed = 30
  const idle = roadFeel(car, 100)
  assert.ok(Object.values(idle).every((v) => v === 0))
  car.abs = 1
  assert.ok(roadFeel(car, 100).leftTrigger > 0.5 && !roadFeel(car, 100).rightTrigger)
  car.abs = 0
  car.tc = 0.75
  const throttle = roadFeel(car, 100)
  assert.ok(throttle.rightTrigger > 0.5 && !throttle.leftTrigger)
  car.jolt = 1
  assert.ok(roadFeel(car, 60).strongMagnitude === 0.6)
  const calls: string[] = []
  const motor = feedback({
    effects: ['dual-rumble', 'trigger-rumble'],
    async playEffect(type, options) {
      calls.push(type)
      assert.ok(options && (options.duration ?? 0) < 200)
      return 'complete'
    },
    async reset() {
      calls.push('reset')
      return 'complete'
    },
  })
  for (const t of [0, 8, 16, 25, 37, 51, 92, 126]) motor.update(car, 65, t)
  motor.stop()
  motor.stop()
  assert.deepEqual(calls, ['trigger-rumble', 'trigger-rumble', 'reset'])
  assert.equal(await feedback().test(65), false)
  const denied = feedback({
    async playEffect() {
      throw new Error('NotSupportedError')
    },
    async reset() {
      return 'complete'
    },
  })
  assert.equal(await denied.test(100), false)
  assert.equal(denied.available, false)
})

test('right stick and held R3 stay independent of steering, pedals and camera commands', () => {
  const pad = hardware()
  const read = () => readPad(pad, standard, normal)
  pad.axes = [-1, 0, 0.08, -0.07]
  pad.buttons[7] = button(1)
  assert.deepEqual([read().lookX, read().lookY, read().rear], [0, 0, false])
  pad.axes[2] = 1
  pad.axes[3] = -1
  pad.buttons[11] = button(1)
  const input = drivingInput(read(), true)
  assert.deepEqual([input.lookX, input.lookY, input.rear], [1, -1, true])
  assert.deepEqual([input.axis, input.pedal, read().held], [-1, 1, 0])
  pad.buttons[11] = button(0)
  pad.axes[2] = -0.54
  pad.axes[3] = 0.54
  assert.deepEqual([read().lookX, read().lookY, read().rear], [-0.5, 0.5, false])
  pad.axes.length = 2
  assert.deepEqual([read().lookX, read().lookY], [0, 0])
})

test('legacy layouts stay neutral and calibrated look axes can be inverted or skipped', () => {
  const pad = hardware()
  const old = { steer: standard.steer, gas: standard.gas, brake: standard.brake, keys: {} }
  assert.ok(layoutFits(old, pad))
  const wizard = calibration(pad)
  const sample = () => wizard.sample(pad)
  sample()
  function tap(index: number) {
    pad.buttons[index] = button(1)
    sample()
    pad.buttons[index] = button(0)
    sample()
  }
  function push(index: number) {
    pad.axes[index] = -1
    sample()
    pad.axes[index] = 0
    sample()
  }
  push(0)
  tap(7)
  tap(6)
  for (let i = 3; i < 9; i++) wizard.skip()
  push(0)
  assert.equal(wizard.status().step, 9)
  push(1)
  push(1)
  assert.equal(wizard.status().step, 10)
  push(2)
  tap(17)
  const saved = sample()
  assert.ok(saved && layoutFits(saved, pad))
  assert.equal(layoutFits({ ...saved, lookX: { axis: 7, center: 0, sign: 1 } }, pad), false)
  pad.axes = [0, -1, 1, 0]
  pad.buttons[17] = button(1)
  const view = readPad(pad, saved, normal)
  assert.deepEqual([view.lookX, view.lookY, view.rear], [1, -1, true])
  const legacy = readPad(pad, old, normal)
  assert.deepEqual([legacy.lookX, legacy.lookY, legacy.rear], [0, 0, false])
})
