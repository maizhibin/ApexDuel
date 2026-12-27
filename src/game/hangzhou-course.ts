import { bridgeMarkers, hangzhouLength, streetControls } from './hangzhou-data.ts'

export const hangzhou = {
  name: '杭州西湖环线',
  country: '中国',
  difficulty: '城市',
  series: 'city',
  lapLength: hangzhouLength,
  points: streetControls,
} as const

// These are the limits of each gentle approach and descent, not the
// span of the masonry arch. The flat ground on both banks stays at datum.
export const hangzhouBridges = bridgeMarkers.map(([name, s, height]) => ({
  name,
  s,
  height,
  start: s - 56,
  end: s + 56,
}))

export const hangzhouElevation = [
  [0, 0],
  ...hangzhouBridges.flatMap(({ start, s, height, end }) => [
    [start, 0],
    [s, height],
    [end, 0],
  ]),
  [hangzhouLength, 0],
]
