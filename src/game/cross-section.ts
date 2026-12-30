import type { RoadSample, Sample } from './circuit.ts'

// Metres out from the edge of the asphalt. The wheel contact calculation
// and both faces of the striped kerb follow the same cross-section.
export const kerbProfile = { lip: 0.009, crest: 0.82, height: 0.072, end: 0.93 } as const

// On the Nordschleife straights meet the verge directly. No striped
// kerb, vibration or painted runoff on the concrete side of a Karussell.
export function hasKerb(p: Sample, lateral: number) {
  return !p.halfWidth || (Math.abs(p.bend) > 0.0035 && (p.apron ?? 0) * lateral >= 0)
}

// Positive crossfall rises to the driver's right. The speedway is banked
// all the way to the wall. Surveyed verges level off at the asphalt edge.
export const concreteJoint = 1.5
export function crossHeight(p: Sample, offset: number) {
  if (!p.halfWidth) return offset * (p.bank ?? 0)
  const d = Math.max(-p.halfWidth, Math.min(p.halfWidth, offset))
  const apron = p.apron ?? 0
  const inside = Math.max(0, -Math.sign(apron) * d - concreteJoint)
  return d * (p.bank ?? 0) - Math.abs(apron) * inside
}

// The chassis rests on the chord between its two contact patches. At a
// concrete joint or a verge, its midpoint need not be on the road surface.
// Both functions take the unshifted road sample, before fitting the axle.
const halfTrack = 0.82
export function axleHeight(p: RoadSample, offset: number) {
  return p.height + (crossHeight(p, offset + halfTrack) + crossHeight(p, offset - halfTrack)) * 0.5
}

export function axleBank(p: Sample, offset: number) {
  return (crossHeight(p, offset + halfTrack) - crossHeight(p, offset - halfTrack)) / (2 * halfTrack)
}

// The crown between the tyres can be higher than their supporting plane.
// Only one edge or concrete joint can fall under the axle at a time.
export function axleCrown(p: RoadSample, offset: number, height: number) {
  if (!p.halfWidth) return 0
  const seam =
    Math.abs(offset) > p.halfWidth - halfTrack
      ? Math.sign(offset) * p.halfWidth
      : -Math.sign(p.apron ?? 0) * concreteJoint
  const dx = seam - offset
  if (!seam || Math.abs(dx) >= halfTrack) return 0
  return Math.max(0, p.height + crossHeight(p, seam) - height - dx * axleBank(p, offset))
}
