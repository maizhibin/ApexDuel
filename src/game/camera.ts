export const cameras = ['chase', 'cockpit', 'windshield', 'bumper'] as const
export type CameraMode = (typeof cameras)[number]
export const cameraNames: Record<CameraMode, string> = {
  chase: '跟车',
  cockpit: '车内',
  windshield: '前车窗',
  bumper: '前保险杠',
}
export function isCamera(value: string | null): value is CameraMode {
  return cameras.some((mode) => mode === value)
}
export function nextCamera(mode: CameraMode, reverse = false) {
  const index = cameras.indexOf(mode) + (reverse ? -1 : 1)
  return cameras[(index + cameras.length) % cameras.length]
}
