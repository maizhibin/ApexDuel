import type { Circuit } from '../game/circuit.ts'

// Forward stations from the timing line. The BEV and EA surface/ground
// differences distinguish tall tree belts from open hills and airfield.
// Heights span the crowns, not the grandstands. See docs/GRAND-PRIX.md.
type Belt = [from: number, to: number, near: number, far: number, height: number]
const spielbergLeft: Belt[] = [
  [625, 1149, 70, 100, 18],
  [1150, 1330, 55, 100, 19],
  [2275, 2340, 78, 100, 15],
  [3450, 3690, 22, 90, 25],
  [3750, 3795, 41, 74, 18],
  [3950, 4180, 55, 100, 17],
]
const spielbergRight: Belt[] = [
  [3380, 3690, 22, 86, 29],
  [3691, 3885, 38, 73, 22],
]
const silverstoneLeft: Belt[] = [
  [700, 840, 125, 200, 16],
  [2540, 2610, 150, 175, 12],
  [3290, 3380, 55, 145, 13],
  [3250, 3420, 75, 175, 15],
  [3200, 3510, 120, 210, 16],
  [4230, 4300, 68, 100, 7],
  [4580, 4660, 68, 100, 7],
  [5090, 5240, 110, 210, 14],
]

export function treeBelt(country: string | undefined, s: number, side: number) {
  const bands =
    country === '奥地利'
      ? side < 0
        ? spielbergLeft
        : spielbergRight
      : country === '英国' && side < 0
        ? silverstoneLeft
        : undefined
  return bands?.find(([from, to]) => s >= from && s <= to)
}

// Selected turn landmarks. Rounded OSM grandstand centroids and
// long-edge bearings relative to the tangent. © OpenStreetMap
// contributors, ODbL 1.0. The buildings use our own 9 m modules.
type Site = [station: number, offset: number, heading: number, bays: number]
const stands: Record<string, Site[]> = {
  意大利: [
    [309, -37, 0, 6],
    [402, 25, 1, 6],
    [702, -25, -1, 5],
    [797, 36, 10, 7],
    [870, 53, 18, 5],
    [1070, -52, 19, 7],
    [2290, 35, -12, 3],
    [4164, 31, -7, 6],
    [4308, 34, -2, 5],
    [4907, -24, 0, 7],
    [5158, -35, -30, 7],
    [5667, -38, 7, 7],
  ],
  英国: [
    [346, -38, 3, 8],
    [483, -94, 32, 6],
    [725, -79, 23, 7],
    [891, -71, -42, 6],
    [1926, 44, 20, 3],
    [2300, -44, -1, 8],
    [2451, -41, -6, 7],
    [3018, -50, 3, 6],
    [3076, -62, -22, 7],
    [3167, -92, 5, 7],
    [3973, -84, 24, 9],
    [4113, -72, 16, 7],
  ],
  中国: [
    [526, -44, -14, 8],
    [591, -120, -25, 7],
    [653, -112, 5, 8],
    [3264, -61, -10, 3],
    [3308, -72, -4, 3],
    [3353, -74, -1, 3],
    [3394, -77, -3, 3],
    [3436, -79, -2, 3],
    [3482, -80, -3, 3],
    [4661, -26, 0, 10],
    [4972, -43, -1, 10],
  ],
  奥地利: [
    [448, -29, -12, 7],
    [661, -48, 4, 9],
    [880, -49, -6, 8],
    [1425, -106, 2, 8],
    [2223, -125, -3, 8],
    [2929, -99, -8, 7],
    [3883, -74, 17, 6],
    [3981, -43, 14, 8],
  ],
}

export function standSites(circuit: Circuit) {
  const sign = circuit.reversed ? -1 : 1
  return (stands[circuit.country ?? ''] ?? []).map(([s, d, heading, bays]) => {
    const distance = s * sign
    const side = Math.sign(d) * sign
    const p = circuit.at(distance, d * sign)
    const a = Math.atan2(p.tx, -p.tz) + (heading * Math.PI) / 180
    const tx = Math.sin(a),
      tz = -Math.cos(a)
    // The existing stand is centred 23 m to one side of its origin.
    // Move that origin to seat the centre at the measured footprint.
    const point = {
      x: p.x + tz * 23 * side,
      z: p.z - tx * 23 * side,
      tx,
      tz,
      bend: 0,
      height: circuit.groundAt(p.x, p.z),
    }
    return { point, side, distance, bays }
  })
}
