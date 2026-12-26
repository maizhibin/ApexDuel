// Hand-built control polygons in metres. The points are intersections of
// tangents. Compound bends use several radii. See docs/CIRCUITS.md.
export const grandPrixLayouts = [
  {
    name: '蒙扎国家赛车场',
    series: 'f1',
    country: '意大利',
    difficulty: '标准',
    lapLength: 5793,
    points: [
      [0, 0, 0],
      // Rettifilo and Curva Grande
      [0, -627, 50],
      [68, -656, 50],
      [10, -1215, 305],
      // Roggia, the two Lesmos and the kink at Serraglio
      [635, -1360, 52],
      [654, -1434, 52],
      [1025, -1546, 97],
      [1138, -1176, 79],
      [621, -836, 595],
      // Ascari
      [315, -443, 72],
      [323, -358, 101],
      [253, -267, 81],
      // Parabolica opens out onto the pit straight
      [263, 789, 95],
      [0, 699, 164],
    ],
  },
  {
    name: '银石赛道',
    series: 'f1',
    country: '英国',
    difficulty: '进阶',
    lapLength: 5891,
    points: [
      [0, 0, 0],
      // Abbey and Farm
      [0, -349, 104],
      [118, -409, 119],
      // Village, The Loop and Aintree
      [150, -669, 55],
      [355, -609, 47],
      [258, -825, 159],
      // Brooklands, Luffield, Woodcote and Copse
      [-525, -751, 102],
      [-521, -560, 64],
      [-663, -574, 68],
      [-653, -825, 217],
      [-232, -1300, 165],
      // Maggotts, Becketts and Chapel
      [224, -960, 238],
      [343, -932, 82],
      [361, -773, 93],
      [523, -761, 74],
      [499, -555, 188],
      // Stowe, Vale and Club
      [749, 190, 131],
      [545, 299, 218],
      [188, 194, 45],
      [204, 333, 56],
      [0, 321, 91],
    ],
  },
  {
    name: '上海国际赛车场',
    series: 'f1',
    country: '中国',
    difficulty: '进阶',
    lapLength: 5451,
    points: [
      [0, 0, 0],
      // T1–2 tighten into the first spiral, T3–4 unwind left
      [0, -550, 108],
      [208, -515, 80],
      [178, -342, 51],
      [75, -337, 47],
      [75, -226, 47],
      [188, -246, 117],
      // T5 and the T6 hairpin
      [338, -430, 280],
      [575, -442, 47],
      [603, -341, 47],
      // T7–8 sweep into T9–10
      [241, -195, 140],
      [241, -87, 142],
      [393, -104, 93],
      [405, 16, 92],
      [188, 53, 69],
      [254, 169, 66],
      // T11–13 lead onto the back straight
      [674, 26, 50],
      [611, -127, 47],
      [823, -121, 89],
      [809, 65, 113],
      // T14 hairpin, T15 kink and the final left
      [-351, 484, 50],
      [-378, 386, 46],
      [-273, 342, 275],
      [0, 267, 71],
    ],
  },
  {
    name: '红牛环赛道',
    series: 'f1',
    country: '奥地利',
    difficulty: '标准',
    lapLength: 4326,
    points: [
      [0, 0, 0],
      // T1, shallow left at T2, tight right at T3
      [0, -416, 77],
      [639, -539, 549],
      [987, -723, 48],
      // T4–5 then the two lefts at T6–7
      [615, 136, 55],
      [498, -42, 180],
      [693, -458, 105],
      [274, -384, 109],
      // T8, Rindt and the final right
      [388, -118, 225],
      [242, 362, 160],
      [0, 406, 78],
    ],
  },
] as const
