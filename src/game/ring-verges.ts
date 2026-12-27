// Rounded samples from the LVermGeoRP DOP20 orthophotos, in forward metres from
// T13. Each profile follows one guardrail, not the edge of the pavement.
// Keep runoffs independent of the racing line and of the direction of play.
type Verge = {
  side: -1 | 1
  sand?: [from: number, to: number]
  rail: [s: number, distance: number][]
}

export const ringWall = 8.6
const profiles: Verge[] = [
  // Aremberg. Gravel on the outside, grass down to the bridge on the inside.
  {
    side: -1,
    sand: [3802, 3996],
    rail: [
      [3816, ringWall],
      [3824, 10],
      [3832, 12.4],
      [3850, 18.5],
      [3860, 19.5],
      [3896, 17.3],
      [3920, 16.1],
      [3942, 17],
      [3960, 15.5],
      [3976, 13.2],
      [3990, 10.9],
      [4012, ringWall],
    ],
  },
  {
    side: 1,
    rail: [
      [3720, ringWall],
      [3784, 17.3],
      [3800, 16.6],
      [3838, 19.3],
      [3884, 15.8],
      [3970, ringWall],
    ],
  },
  // The short escape at Adenauer Forst.
  {
    side: -1,
    rail: [
      [5060, ringWall],
      [5104, 12.6],
      [5114, 13.5],
      [5144, ringWall],
    ],
  },
  // Open grass inside the concrete bowl. Keep the central service path clear.
  {
    side: -1,
    rail: [
      [11920, ringWall],
      [11966, 14],
      [12010, 16],
      [12096, 16],
      [12148, 13],
      [12180, ringWall],
    ],
  },
  // Brünnchen exit and the long inside grass at Galgenkopf.
  {
    side: -1,
    sand: [14422, 14530],
    rail: [
      [14422, ringWall],
      [14448, 13.8],
      [14472, 14.4],
      [14496, 11],
      [14516, ringWall],
    ],
  },
  {
    side: 1,
    rail: [
      [17478, ringWall],
      [17514, 13.4],
      [17542, 15.4],
      [17586, 12.6],
      [17618, ringWall],
    ],
  },
]

const regular = { wall: ringWall, sand: false }
const gravel = { wall: ringWall, sand: true }

export function ringVerge(s: number, lateral: number) {
  for (const { side, sand, rail } of profiles) {
    if (lateral * side <= 0) continue
    const trap = !!sand && s >= sand[0] && s <= sand[1]
    if (s < rail[0][0] || s > rail[rail.length - 1][0]) {
      if (trap) return gravel
      continue
    }
    for (let i = 1; i < rail.length; i++) {
      const [end, b] = rail[i]
      if (s > end) continue
      const [start, a] = rail[i - 1]
      return { wall: a + ((b - a) * (s - start)) / (end - start), sand: trap }
    }
  }
  return regular
}
