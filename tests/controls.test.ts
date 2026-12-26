import assert from 'node:assert/strict'
import { test } from 'node:test'
import { steeringAxis } from '../src/ui/controls.ts'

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
