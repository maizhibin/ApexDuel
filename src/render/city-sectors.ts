import { Group, type Material } from 'three'
import type { Point } from '../game/circuit.ts'
import { type Batch, batch } from './graphics.ts'

// A sector is visible to the nearest human or replay camera. Keep the
// coordinate system in forward world metres even when racing in reverse.
export function sectors(root: Group, material: Material, span: number, reach: number) {
  const cells = new Map<number, { x: number; z: number; buffer: Batch }>()
  function at(x: number, z: number) {
    const i = Math.floor(x / span),
      j = Math.floor(z / span),
      id = i * 8192 + j
    let cell = cells.get(id)
    if (!cell) {
      cell = { x: (i + 0.5) * span, z: (j + 0.5) * span, buffer: batch(material) }
      cells.set(id, cell)
    }
    return cell.buffer
  }
  function finish() {
    const parts = Array.from(cells.values(), ({ x, z, buffer }) => {
      const group = new Group()
      buffer.addTo(group)
      root.add(group)
      return { x, z, group }
    })
    cells.clear()
    const limit = (reach + span * 0.72) ** 2
    return (focus: Point[]) => {
      for (const { x, z, group } of parts) {
        group.visible = focus.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < limit)
      }
    }
  }
  return { at, finish }
}
