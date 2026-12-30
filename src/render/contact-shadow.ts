import { PlaneGeometry, Quaternion, Vector3 } from 'three'
import { asphaltEdge, type Circuit, type RoadSample } from '../game/circuit.ts'
import { kerbProfile } from '../game/cross-section.ts'

// A flat contact shadow cuts through a raised kerb. Place three columns
// along its edges, then project the existing tyre and floor texture into
// chassis space. This keeps the footprint under the wheels even in a spin.
export function contactShadow() {
  const rows = 8
  const geometry = new PlaneGeometry(5, 7.5, 4, rows)
  const { position, uv } = geometry.attributes
  const flat = position.array.slice()
  const texels = uv.array.slice()
  const point = new Vector3()
  const inverse = new Quaternion()
  let bent = false

  function fit(circuit: Circuit, p: RoadSample, rotation: Quaternion, distance: number, offset: number) {
    const near = circuit.series === 'original' && Math.abs(offset) > asphaltEdge - 3.5
    if (!near && !bent) return
    bent = near
    if (!near) {
      position.array.set(flat)
      uv.array.set(texels)
    } else {
      inverse.copy(rotation).invert()
      const side = Math.sign(offset)
      const { lip, height, crest, end } = kerbProfile
      const half = 4.8
      const edge = asphaltEdge * side
      const scale = 1 - p.bend * offset
      for (let row = 0; row <= rows; row++) {
        const sample = circuit.at(distance + (half * (1 - (2 * row) / rows)) / scale)
        function vertex(column: number, lane: number, rise: number) {
          const i = row * 5 + (side > 0 ? column : 4 - column)
          point
            .set(
              sample.x - sample.tz * lane - p.x,
              sample.height + (sample.bank ?? 0) * lane + rise - p.height,
              sample.z + sample.tx * lane - p.z,
            )
            .applyQuaternion(inverse)
          position.setXYZ(i, point.x, -point.z, point.y)
          uv.setXY(i, 0.5 + point.x / 5, 0.5 - point.z / 7.5)
        }
        vertex(0, offset - half * side, 0)
        vertex(1, edge, lip)
        vertex(2, edge + crest * side, height)
        vertex(3, edge + end * side, 0)
        vertex(4, offset + half * side, 0)
      }
    }
    position.needsUpdate = uv.needsUpdate = true
  }
  return { geometry, fit }
}
