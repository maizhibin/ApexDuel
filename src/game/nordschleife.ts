import { ringFrame, ringKnots, ringRelief } from './nordschleife-data.ts'
import { surveyRoad } from './survey.ts'

export const nordschleife = {
  name: '纽博格林北环',
  series: 'ring',
  country: '德国',
  difficulty: '挑战',
  ...surveyRoad({ length: 20832, frame: ringFrame, knots: ringKnots, terrain: ringRelief }, 2),
} as const

export const ringMap = nordschleife.project
