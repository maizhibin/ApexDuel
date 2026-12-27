import { tr } from '../i18n.ts'
import { smooth } from './circuit.ts'
import type { Controls } from './race.ts'

export const cameras = ['chase', 'cockpit', 'windshield', 'bumper'] as const
export type CameraMode = (typeof cameras)[number]
export const defaultStability = 65
export const cameraNames: Record<CameraMode, string> = {
  chase: tr('跟车'),
  cockpit: tr('车内'),
  windshield: tr('前车窗'),
  bumper: tr('前保险杠'),
}
export function isCamera(value: string | null): value is CameraMode {
  return cameras.some((mode) => mode === value)
}
export function nextCamera(mode: CameraMode, reverse = false) {
  const index = cameras.indexOf(mode) + (reverse ? -1 : 1)
  return cameras[(index + cameras.length) % cameras.length]
}

// A glance belongs to the live viewer, never to a saved camera, replay
// sample, or vehicle. R3 cuts straight to the rear without a 180° sweep.
export const neutralLook = () => ({ x: 0, y: 0, rear: false })
export type Look = ReturnType<typeof neutralLook>

function approach(value: number, target: number, dt: number) {
  if (value === target) return value
  const next = smooth(value, target, target ? 18 : 27, dt)
  return Math.abs(next - target) < 0.001 ? target : next
}

export function updateLook(look: Look, input?: Controls, dt = 0) {
  const x = input ? approach(look.x, input.lookX ?? 0, dt) : 0
  const y = input ? approach(look.y, input.lookY ?? 0, dt) : 0
  const rear = !!input?.rear
  if (look.x === x && look.y === y && look.rear === rear) return false
  look.x = x
  look.y = y
  look.rear = rear
  return true
}
