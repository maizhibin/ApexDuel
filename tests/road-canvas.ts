import type { TestContext } from 'node:test'

// Only inspect mesh geometry in Node. The game renders the full canvas in the browser.
export function stubBoards(t: TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const noop = () => {}
  const ctx = { fillRect: noop, fillText: noop, beginPath: noop, moveTo: noop, lineTo: noop, fill: noop }
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => ctx }) },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })
}
