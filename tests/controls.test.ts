import assert from 'node:assert/strict'
import { test } from 'node:test'
import { idleControls } from '../src/game/race.ts'
import { controls, steeringAxis } from '../src/ui/controls.ts'

test('touch steering has a neutral centre, progressive travel and a hard stop on either side', () => {
  for (const size of [66, 100, 158]) {
    for (const direction of [-1, 1]) {
      const at = (distance: number) => Math.abs(steeringAxis(direction * distance * size, size))
      assert.equal(at(0.03), 0)
      assert.ok(at(0.11) > 0 && at(0.11) < at(0.2))
      assert.ok(at(0.2) < 0.5 && at(0.2) < at(0.32))
      assert.ok(at(0.32) < 1)
      assert.equal(steeringAxis(direction * size, size), direction)
      assert.equal(steeringAxis(direction * 100, size), direction)
    }
  }
})

test('rear holds are seat-local, survive overlapping sources and release on cancellation or pause', () => {
  const keyboard = new EventTarget()
  const panel = { dataset: {}, querySelector: () => null, toggleAttribute() {} }
  const stick = { style: { setProperty() {} }, setAttribute() {}, classList: { toggle() {} } }
  const rear = [0, 1].map(() =>
    Object.assign(new EventTarget(), { setPointerCapture() {}, classList: { toggle() {} } }),
  )
  const pads = [0, 1].map((id) =>
    Object.assign(new EventTarget(), {
      dataset: { id },
      closest: () => panel,
      querySelector: () => stick,
      querySelectorAll: () => [],
    }),
  )
  const globals = {
    window: keyboard,
    document: {
      body: panel,
      querySelectorAll: () => pads,
      getElementById: (id: string) => (id.startsWith('rear-') ? rear[Number(id.slice(-1))] : null),
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  }
  const originals = Object.getOwnPropertyDescriptors(globalThis)
  try {
    for (const [name, value] of Object.entries(globals))
      Object.defineProperty(globalThis, name, { value, configurable: true })
    const inputs = controls(
      () => true,
      () => false,
      () => false,
    )
    const [p1, p2] = inputs.keys
    const key = (type: string, code: string) =>
      keyboard.dispatchEvent(Object.assign(new Event(type), { code }))
    const pointer = (type: string) =>
      rear[1].dispatchEvent(
        Object.assign(new Event(type), { pointerId: 8, button: 0, pointerType: 'touch' }),
      )
    key('keydown', 'KeyW')
    key('keydown', 'KeyV')
    key('keydown', 'KeyN')
    pointer('pointerdown')
    key('keyup', 'KeyN')
    assert.ok(p1.gas && p1.rear && p2.rear)
    pointer('pointercancel')
    assert.ok(p1.rear && !p2.rear)
    const pad = { ...idleControls(), rear: true, lookX: 1, lookY: -1, pad: true, axis: 1, gas: true }
    inputs.fromPad(0, pad, false)
    key('keyup', 'KeyV')
    assert.ok(p1.gas && p1.rear && p1.lookX === 1 && !p1.pad)
    inputs.connected(0, false)
    assert.ok(!p1.rear && !p1.lookX && p1.gas)
    inputs.fromPad(0, pad, true)
    key('keydown', 'KeyV')
    inputs.fromPad(0, { ...pad, rear: false }, false)
    assert.ok(p1.pad && p1.rear && p1.gas && p1.right === false && p1.axis === 1)
    key('keyup', 'KeyV')
    assert.ok(!p1.rear && p1.gas && p1.axis === 1)
    inputs.fromPad(0, pad, false)
    key('keydown', 'KeyA')
    assert.ok(p1.rear && p1.lookX === 1 && p1.left && !p1.pad)
    inputs.fromPad(0, { ...pad, rear: false, lookX: 0, lookY: 0 }, false, true)
    assert.ok(!p1.rear && !p1.lookX && !p1.lookY && p1.left && !p1.gas)
    pointer('pointerdown')
    pointer('lostpointercapture')
    assert.equal(p2.rear, false)
    pointer('pointerdown')
    inputs.release()
    assert.ok(!p1.lookX && !p1.lookY && !p1.rear && !p2.rear)
  } finally {
    for (const name of Object.keys(globals)) {
      if (originals[name]) Object.defineProperty(globalThis, name, originals[name])
      else Reflect.deleteProperty(globalThis, name)
    }
  }
})
