import { gpData } from './grand-prix-data.ts'
import { surveyRoad } from './survey.ts'

// Distances in metres from the control line, in race direction. A
// recess applies on just one side, including any adjacent gravel bed.
// Gates come from the FIA maps. Barrier setbacks and transitions are
// deliberately compact approximations. See docs/GRAND-PRIX.md.
type Runoff = {
  side: -1 | 1
  from: number
  to: number
  wall: number
  gravel?: [start: number, end: number, gap: number, width?: number]
}

export type Verge = { wall: number; sand: boolean; gravelGap?: number; gravelWidth?: number }

function verges(zones: Runoff[]) {
  return (s: number, side: number, base: Verge): Verge => {
    for (const { side: direction, from, to, wall, gravel } of zones) {
      if (side * direction <= 0) continue
      const d = Math.max(0, from - s, s - to)
      if (d >= 40) continue
      const t = d / 40
      const rail = wall + (base.wall - wall) * t * t * (3 - 2 * t)
      if (gravel && s >= gravel[0] && s <= gravel[1])
        return { wall: rail, sand: true, gravelGap: gravel[2], gravelWidth: gravel[3] }
      return { wall: rail, sand: false }
    }
    return base
  }
}

// Full FIA sectors start at the control line. Keep existing selection IDs,
// shared links and vehicle presets, but use the new geometry in both directions.
export const grandPrixLayouts = [
  {
    name: '蒙扎国家赛车场',
    series: 'f1',
    country: '意大利',
    difficulty: '标准',
    splits: [1909, 3732],
    verge: verges([
      // The usual rail would fold back on itself inside Rettifilo.
      { side: 1, from: 915, to: 951, wall: 8.65 },
      { side: -1, from: 949, to: 986, wall: 9.9, gravel: [942, 990, 1.23, 2.5] },
      { side: 1, from: 2124, to: 2165, wall: 13.4, gravel: [2140, 2180, 1, 2.5] },
      { side: -1, from: 2484, to: 2658, wall: 17, gravel: [2500, 2660, 1.5] },
      { side: -1, from: 2846, to: 2995, wall: 17, gravel: [2854, 2990, 1.5] },
      { side: 1, from: 3930, to: 3980, wall: 17 },
      { side: -1, from: 5115, to: 5360, wall: 17 },
    ]),
    ...surveyRoad(gpData.monza, 4),
  },
  {
    name: '银石赛道',
    series: 'f1',
    country: '英国',
    difficulty: '进阶',
    splits: [1823, 4287],
    verge: verges([
      { side: -1, from: 368, to: 495, wall: 17 },
      { side: -1, from: 852, to: 960, wall: 17 },
      { side: 1, from: 1885, to: 2045, wall: 17 },
      { side: -1, from: 3014, to: 3250, wall: 17.5 },
      { side: -1, from: 3955, to: 4125, wall: 17 },
      { side: -1, from: 4950, to: 5180, wall: 17 },
      { side: -1, from: 5600, to: 5730, wall: 17, gravel: [5660, 5730, 2] },
    ]),
    ...surveyRoad(gpData.silverstone, 4),
  },
  {
    name: '上海国际赛车场',
    series: 'f1',
    country: '中国',
    difficulty: '进阶',
    splits: [1430, 2999],
    verge: verges([
      { side: -1, from: 530, to: 815, wall: 16 },
      { side: -1, from: 1550, to: 1730, wall: 17 },
      { side: 1, from: 2520, to: 2720, wall: 17 },
      { side: -1, from: 3220, to: 3570, wall: 17.5 },
      { side: -1, from: 4780, to: 4860, wall: 17.5 },
      { side: 1, from: 4792, to: 4828, wall: 9.1 },
      { side: 1, from: 5150, to: 5260, wall: 16 },
    ]),
    ...surveyRoad(gpData.shanghai, 4),
  },
  {
    name: '红牛环赛道',
    series: 'f1',
    country: '奥地利',
    difficulty: '标准',
    splits: [1215, 2912],
    verge: verges([
      { side: -1, from: 430, to: 511, wall: 17, gravel: [456, 524, 1.5] },
      { side: 1, from: 1380, to: 1416, wall: 9.1 },
      { side: -1, from: 1365, to: 1466, wall: 17, gravel: [1385, 1466, 1.5] },
      { side: -1, from: 2177, to: 2310, wall: 17, gravel: [2190, 2310, 1.8] },
      { side: 1, from: 2641, to: 2846, wall: 17, gravel: [2650, 2846, 1.8] },
      { side: 1, from: 2960, to: 3130, wall: 17 },
      { side: -1, from: 3760, to: 3900, wall: 17, gravel: [3790, 3900, 1.5, 2.5] },
      { side: -1, from: 3990, to: 4140, wall: 17, gravel: [4010, 4140, 1.5, 2.5] },
    ]),
    ...surveyRoad(gpData.redbull, 4),
  },
] as const
