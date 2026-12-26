import type { Model } from '../game/vehicles.ts'
import { makeFormula } from './chassis.ts'
import { makeGT } from './gt.ts'

export function carModel(id: number, model: Model) {
  return { model, ...(model === 'formula' ? makeFormula(id) : makeGT(id, model)) }
}
export type Visual = ReturnType<typeof carModel>
