// Standalone 20.832 km lap with the grid at T13. Each triple holds the
// tangent intersection and maximum corner radius in metres.
export const nordschleife = {
  name: '纽博格林北环',
  series: 'ring',
  country: '德国',
  difficulty: '挑战',
  lapLength: 20832,
  points: [
    [0, 0, 0],
    // T13 straight and Sabine-Schmitz-Kurve
    [0, -264, 78],
    // Hatzenbach
    [-212, -389, 246],
    [-333, -621, 74],
    [21, -763, 206],
    [82, -949, 89],
    [52, -1117, 63],
    [260, -1107, 69],
    [319, -1308, 64],
    [449, -1284, 78],
    // Hocheichen and Quiddelbacher Höhe
    [524, -1487, 63],
    [732, -1382, 80],
    [1021, -1624, 560],
    // Flugplatz and Schwedenkreuz
    [1191, -1734, 130],
    [1389, -1690, 171],
    [1788, -1319, 580],
    [2076, -1213, 741],
    [2231, -1320, 264],
    // Aremberg and Fuchsröhre
    [2253, -1640, 71],
    [2548, -1408, 466],
    [2751, -1334, 270],
    [2879, -1151, 328],
    // Adenauer Forst and Metzgesfeld
    [3159, -1091, 90],
    [3236, -1279, 52],
    [3343, -1124, 55],
    [3158, -917, 108],
    [3328, -852, 193],
    [3508, -647, 122],
    [3693, -760, 84],
    // Kallenhard
    [3875, -539, 76],
    [3596, -331, 110],
    [3526, -192, 129],
    [3288, -196, 135],
    // Wehrseifen and Breidscheid
    [3120, -340, 84],
    [3078, -570, 54],
    [2894, -537, 54],
    [3008, -257, 179],
    [3015, -131, 109],
    [2840, 43, 68],
    // Ex-Mühle, Lauda and Bergwerk
    [3389, 102, 78],
    [3471, 293, 224],
    [3801, 281, 68],
    // Kesselchen and Klostertal
    [3571, 497, 199],
    [3508, 761, 335],
    [3325, 1063, 488],
    [3210, 1480, 389],
    [3601, 1805, 192],
    [3624, 2022, 201],
    [3746, 2174, 81],
    [3522, 2246, 98],
    // Caracciola-Karussell
    [3116, 1924, 48],
    [2985, 2074, 48],
    [3257, 2357, 119],
    [3300, 2508, 104],
    [3636, 2527, 117],
    // Hohe Acht, Hedwigshöhe and Wippermann
    [3755, 2663, 83],
    [3557, 2794, 172],
    [3500, 2915, 104],
    [3347, 2943, 74],
    [3253, 3039, 86],
    // Eschbach and Brünnchen
    [3119, 2999, 96],
    [3016, 3129, 89],
    [2824, 3116, 88],
    [2711, 2930, 95],
    [2523, 2853, 94],
    [2552, 2658, 90],
    // Pflanzgarten and Stefan-Bellof-S
    [2297, 2562, 105],
    [2210, 2340, 182],
    [2080, 2237, 258],
    [2069, 2001, 172],
    [1948, 1944, 145],
    // Schwalbenschwanz and Kleines Karussell
    [2021, 1646, 94],
    [1785, 1562, 53],
    [1620, 1877, 180],
    // Galgenkopf, Döttinger Höhe and Antoniusbuche
    [1848, 2089, 121],
    [1666, 2485, 95],
    [497, 828, 610],
    // Tiergarten, Hohenrain and the return to T13
    [288, 724, 216],
    [273, 552, 109],
    [38, 563, 55],
    [179, 379, 61],
    [0, 264, 67],
  ],
} as const

// Distance and elevation relative to T13 in metres. Compression leaves
// room for a flat grid, and softens the steepest climbs for road cars.
const profile = [
  [0, 0],
  [210, 0],
  [600, -18],
  [1050, -32],
  [1750, -22],
  [2180, -26],
  [2500, -38],
  [2920, -23],
  [3550, -35],
  [3850, -38],
  [4070, -34],
  [4350, -42],
  [4950, -78], // Fuchsröhre
  [5420, -58],
  [5780, -64],
  [6300, -79],
  [7000, -101],
  [7700, -129],
  [8130, -138],
  [8580, -153], // Breidscheid
  [9090, -137],
  [9360, -132],
  [9580, -134],
  [10250, -116],
  [11300, -84],
  [11900, -66],
  [12450, -49],
  [13050, -23],
  [13590, -8], // Hohe Acht
  [14200, -21],
  [14450, -20],
  [14840, -33],
  [15100, -28],
  [15530, -44],
  [15820, -36],
  [16680, -30],
  [17000, -26],
  [17400, -32],
  [18300, -38],
  [19380, -15],
  [19890, -23],
  [20380, -4],
  [20622, 0],
  [20832, 0],
]

// Monotone cubic Hermite interpolation keeps a continuous grade. At
// each crest or dip the tangent is horizontal to avoid overshooting.
export function ringElevation(samples: { height: number; grade: number }[], step: number) {
  const slopes = profile.slice(1).map(([s, h], i) => (h - profile[i][1]) / (s - profile[i][0]))
  const tangent = profile.map((_, i) => {
    const a = slopes[i - 1] ?? 0
    const b = slopes[i] ?? 0
    return a * b > 0 ? (2 * a * b) / (a + b) : 0
  })
  let segment = 0
  for (let i = 0; i < samples.length; i++) {
    const s = i * step
    while (s > profile[segment + 1][0]) segment++
    const [start, y] = profile[segment]
    const span = profile[segment + 1][0] - start
    const t = (s - start) / span
    const a = tangent[segment]
    const b = 3 * slopes[segment] - 2 * a - tangent[segment + 1]
    const c = a + tangent[segment + 1] - 2 * slopes[segment]
    samples[i].height = y + (s - start) * (a + t * (b + t * c))
    samples[i].grade = a + t * (2 * b + 3 * t * c)
  }
}
