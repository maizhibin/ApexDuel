// Distances along the horizontal centreline and metres above the grid.
// Leave both ends level. The circuit builder supplies the timing line.
export const yunfengProfile = [
  [210, 0],
  [455, 13],
  [705, 27],
  [980, 13],
  [1190, 18],
  [1610, -3],
  [1800, 3],
  [1930, 0],
] as const

// The back stretch passes over a low ridge between the two long sweepers.
export const skywingProfile = [
  [210, 0],
  [404, 5],
  [665, 14],
  [820, 12],
  [1010, 4],
  [1180, 0],
] as const

// Start of roll-in, full bank, end of full bank, level again, degrees.
// The two tighter turns bookending the grid carry the steepest banking.
const skywingTurns = [
  [134, 230, 269, 367, 18],
  [430, 516, 604, 690, 14],
  [707, 798, 858, 951, 15],
  [1006, 1100, 1180, 1270, 18],
]

export function skywingBank(s: number) {
  for (const [start, entry, exit, end, degrees] of skywingTurns) {
    if (s <= start || s >= end) continue
    const t = Math.min(1, (s - start) / (entry - start), (end - s) / (end - exit))
    // All four forward turns go right. Positive offsets are on the low side.
    return -Math.tan((degrees * Math.PI) / 180) * t * t * (3 - 2 * t)
  }
  return 0
}

// Two shelves separated by the switchbacks and a dip below the summit.
export const silverFirProfile = [
  [210, 0],
  [530, 13],
  [685, 10],
  [945, 28],
  [1140, 40],
  [1450, 21],
  [1660, 27],
  [1910, 11],
  [2070, 0],
] as const

// Tangent intersections and bend radii in metres. The port and lake
// run clockwise along the waterfront. The canyon turns left off the grid.
export const originalRoutes = [
  {
    name: '星港滨海赛道',
    difficulty: '高速',
    theme: 'harbor',
    lapLength: 4470,
    // Keep both quays at sea level. Climb inland over the terminal,
    // descend to the container yard, then take the rising expressway.
    elevation: [
      [1440, 0],
      [1840, 18],
      [2210, 3],
      [2450, 3],
      [2840, 14],
      [3210, 5],
      [3570, 10],
      [3910, 0],
    ],
    points: [
      [0, 0, 0],
      [0, -900, 112],
      [590, -900, 128],
      // A pair of slower right angles inside the container terminal.
      [590, -485, 80],
      [320, -485, 66],
      [320, -259, 70],
      [733, -259, 134],
      [873, 53, 185],
      [667, 296, 134],
      [463, 260, 176],
      [344, 512, 87],
      [0, 512, 118],
    ],
  },
  {
    name: '赤岩峡谷赛道',
    difficulty: '技术',
    theme: 'canyon',
    lapLength: 3310,
    // The hairpins climb in steps. Cross the high wind farm, drop
    // back into the canyon and crest one last spur before the arch.
    elevation: [
      [215, 0],
      [550, 16],
      [705, 20],
      [990, 39],
      [1350, 58],
      [1640, 49],
      [1950, 27],
      [2170, 22],
      [2440, 33],
      [2740, 16],
      [3080, 0],
    ],
    points: [
      [0, 0, 0],
      [0, -383, 76],
      // Two opposing hairpins feed a narrow run to the wind farm.
      [-377, -383, 54],
      [-137, -214, 51],
      [-494, -214, 60],
      [-494, -478, 47],
      [-633, -478, 71],
      [-762, -303, 74],
      [-601, -66, 75],
      [-743, 125, 84],
      [-579, 311, 79],
      [-388, 185, 69],
      [-219, 396, 76],
      [0, 327, 80],
    ],
  },
  {
    name: '镜湖山地赛道',
    difficulty: '山路',
    theme: 'lake',
    lapLength: 3918,
    points: [
      [0, 0, 0],
      [0, -470, 105],
      [382, -470, 85],
      [456, -754, 109],
      [794, -697, 113],
      [855, -488, 78],
      // A slalom over the ridge, then a downhill run back to the shore.
      [691, -295, 74],
      [850, -97, 64],
      [644, 23, 69],
      [763, 251, 75],
      [604, 510, 96],
      [411, 402, 83],
      [228, 612, 86],
      [0, 430, 96],
    ],
  },
  {
    name: '极光冰湾赛道',
    difficulty: '山海',
    theme: 'fjord',
    lapLength: 4390,
    points: [
      [0, 0, 0],
      [0, -571, 106],
      [306, -671, 145],
      [552, -634, 100],
      [551, -355, 89],
      [257, -355, 68],
      [249, -146, 68],
      [628, -207, 94],
      [875, -95, 141],
      [814, 214, 90],
      [531, 78, 62],
      [638, 381, 92],
      [369, 583, 112],
      [164, 448, 89],
      [0, 577, 94],
    ],
  },
] as const

export type Theme = (typeof originalRoutes)[number]['theme']

// Two low lakeside bridges frame a climb over the saddle. Heights relative
// to the start straight. Leave a short plateau at the head of the slalom.
export const lakeProfile = [
  [0, 0],
  [310, 0],
  [590, 13],
  [850, 29],
  [1120, 33],
  [1530, 59],
  [1720, 64],
  [1990, 56],
  [2220, 60],
  [2460, 49],
  [2730, 33],
  [2930, 27],
  [3240, 9],
  [3610, 0],
  [3918, 0],
]

// The lighthouse and exposed northern shore give way to two high saddles
// with a dip between them, before the descent to the fishing village.
export const fjordProfile = [
  [0, 0],
  [210, 0],
  [545, 13],
  [850, 3],
  [1060, 5],
  [1470, 34],
  [1730, 50],
  [1880, 48],
  [2290, 75],
  [2480, 78],
  [2730, 70],
  [2930, 74],
  [3380, 42],
  [3600, 26],
  [3820, 14],
  [4100, 0],
  [4390, 0],
]
