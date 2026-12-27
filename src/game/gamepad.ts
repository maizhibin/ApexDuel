import { pick, tr } from '../i18n.ts'
import { defaultStability } from './camera.ts'
import { clamp } from './circuit.ts'
import type { Controls } from './race.ts'

export type Source = 'keyboard' | 'touch' | 'pad'
export type DeviceMode = Source | 'auto'
export type DrivingMode = 'arcade' | 'simulation'
export const adjustments = {
  dead: { label: tr('摇杆死区'), min: 0, max: 30, initial: 8 },
  feel: { label: tr('转向灵敏度'), min: 0, max: 100, initial: 55 },
  trigger: { label: tr('扳机死区'), min: 0, max: 25, initial: 3 },
  vibration: { label: tr('振动强度'), min: 0, max: 100, initial: 65 },
}
export type Adjustment = keyof typeof adjustments
export type Preferences = Record<Adjustment | 'stability', number> & {
  mode: DeviceMode
  driving: DrivingMode
}
export const settingsFor = (data?: Partial<Preferences>, reducedMotion = false): Preferences => {
  const bounded = (key: Adjustment) => {
    const { min, max, initial } = adjustments[key]
    const value = data?.[key]
    return typeof value === 'number' && Number.isFinite(value)
      ? clamp(Math.round(value), min, max)
      : initial
  }
  const mode = data?.mode
  const stability = data?.stability
  return {
    mode: mode === 'keyboard' || mode === 'touch' || mode === 'pad' ? mode : 'auto',
    driving: data?.driving === 'simulation' ? 'simulation' : 'arcade',
    stability:
      typeof stability === 'number' && Number.isFinite(stability)
        ? clamp(Math.round(stability), 0, 100)
        : reducedMotion
          ? 100
          : defaultStability,
    dead: bounded('dead'),
    feel: bounded('feel'),
    trigger: bounded('trigger'),
    vibration: bounded('vibration'),
  }
}
export type Hardware = Pick<Gamepad, 'axes' | 'buttons'>
type Axis = { axis: number; center: number; sign: number }
type Pedal = Axis | { button: number }
export const buttons = {
  confirm: 0,
  back: 1,
  lights: 2,
  camera: 3,
  previous: 4,
  guide: 5,
  devices: 8,
  menu: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
}
export type Command = keyof typeof buttons
export const commands = Object.keys(buttons) as Command[]
const cameraKeys = ['camera', 'previous'] as const
const otherKeys = commands.filter((key) => key !== 'camera' && key !== 'previous')
const pressThreshold = 0.55
const releaseThreshold = 0.2
export type Layout = {
  steer: Axis
  lookX?: Axis
  lookY?: Axis
  rear?: number
  gas: Pedal
  brake: Pedal
  keys: Partial<Record<Command, number>>
}
export const standard: Layout = {
  steer: { axis: 0, center: 0, sign: 1 },
  lookX: { axis: 2, center: 0, sign: 1 },
  lookY: { axis: 3, center: 0, sign: 1 },
  rear: 11,
  gas: { button: 7 },
  brake: { button: 6 },
  keys: buttons,
}

function unit(value: number) {
  return Number.isFinite(value) ? clamp(value, 0, 1) : 0
}
function physicalAxis(pad: Hardware, { axis, center, sign }: Axis) {
  const delta = pad.axes[axis] - center
  const travel = delta > 0 ? 1 - center : 1 + center
  return travel > 0 && Number.isFinite(delta) ? clamp((sign * delta) / travel, -1, 1) : 0
}
function pressure(pad: Hardware, pedal: Pedal) {
  return 'button' in pedal ? unit(pad.buttons[pedal.button]?.value) : unit(physicalAxis(pad, pedal))
}
export function shapeStick(x: number, { dead, feel }: Preferences) {
  // Re-scale both ends so even a worn stick can reach full steering lock.
  const t = unit((Math.abs(x) * 100 - dead) / (98 - dead))
  return t ? Math.sign(x) * t * (1 - (1 - t) * (0.9 - feel * 0.009)) : 0
}
// Some pressure buttons cross the threshold used by calibration before the
// driver raises "pressed". Wait for release to avoid retriggering on jitter.
export function cameraButtons(pad: Hardware, layout: Layout, previous = 0) {
  let held = 0
  for (const key of cameraKeys) {
    const index = layout.keys[key]
    if (index === undefined) continue
    const button = pad.buttons[index]
    const bit = 1 << buttons[key]
    const threshold = previous & bit ? releaseThreshold : pressThreshold
    if (button?.pressed || unit(button?.value) >= threshold) held |= bit
  }
  return held
}
export function readPad(pad: Hardware, layout: Layout, options: Preferences, previous = 0) {
  let held = cameraButtons(pad, layout, previous)
  for (const key of otherKeys) {
    const index = layout.keys[key]
    if (index !== undefined && pad.buttons[index]?.pressed) held |= 1 << buttons[key]
  }
  const trigger = (level: number) => unit((100 * level - options.trigger) / (100 - options.trigger))
  const stick = physicalAxis(pad, layout.steer)
  const look = (channel?: Axis) => {
    const value = channel ? physicalAxis(pad, channel) : 0
    const travel = unit((Math.abs(value) * 100 - options.dead) / (100 - options.dead))
    return travel ? Math.sign(value) * travel : 0
  }
  const rear = layout.rear === undefined ? undefined : pad.buttons[layout.rear]
  return {
    held,
    stick,
    lookX: look(layout.lookX),
    lookY: look(layout.lookY),
    rear: !!rear?.pressed || unit(rear?.value ?? 0) >= pressThreshold,
    axis: shapeStick(stick, options),
    gas: trigger(pressure(pad, layout.gas)),
    brake: trigger(pressure(pad, layout.brake)),
  }
}
export type Reading = ReturnType<typeof readPad>
export function drivingInput(
  { axis, gas, brake, held, lookX, lookY, rear }: Reading,
  dpad: boolean,
): Controls {
  const digital = dpad
    ? Number(!!(held & (1 << buttons.right))) - Number(!!(held & (1 << buttons.left)))
    : 0
  const steer = digital || axis
  return {
    pad: true,
    lookX,
    lookY,
    rear,
    axis: steer,
    pedal: brake > 0 ? -brake : gas,
    blockReverse: gas > 0,
    gas: gas > 0 && !brake,
    brake: brake > 0,
    left: steer < 0,
    right: steer > 0,
  }
}

// Raw USB receivers may expose triggers as separate axes at -1, inverted
// axes at +1, opposite halves of one axis, or buttons. Never infer wiring
// from the brand, transport or number of buttons.
export const steps = [
  ['steer', tr('把左摇杆推到最右，再松开')],
  ['gas', tr('扣到底再松开油门扳机（RT）')],
  ['brake', tr('扣到底再松开刹车扳机（LT）')],
  ['menu', tr('按下开始 / 暂停键')],
  ['camera', tr('按下切换视角键')],
  ['lights', tr('按下头灯键')],
  ['guide', tr('按下引导线键')],
  ['confirm', tr('按下确认键（手动升挡）')],
  ['back', tr('按下返回键（手动降挡）')],
  ['lookX', pick('把右摇杆推到最右，再松开', 'Push the right stick fully right, then release')],
  ['lookY', pick('把右摇杆推到最下，再松开', 'Push the right stick fully down, then release')],
  ['rear', pick('按下后视键（R3）', 'Press the rear view button (R3)')],
] as const
export function calibration(pad: Hardware) {
  const rest = Array.from(pad.axes)
  const keys: Layout['keys'] = {}
  const layout: Partial<Layout> = { keys }
  let step = 0
  let releasing = true
  let warning = ''
  const occupied = (button: number) =>
    Object.values(keys).includes(button) ||
    [layout.gas, layout.brake].some((p) => p && 'button' in p && p.button === button)
  function sample(raw: Hardware) {
    if (step >= steps.length && !releasing) return layout as Layout
    const axis = raw.axes.findIndex((v, i) => Math.abs(v - rest[i]) > 0.62)
    const button = raw.buttons.findIndex((b) => b.value >= pressThreshold)
    if (releasing) {
      if (
        raw.axes.every((v, i) => Math.abs(v - rest[i]) < 0.24) &&
        raw.buttons.every((b) => b.value < releaseThreshold)
      )
        releasing = false
      return
    }
    const name = steps[step][0]
    const channel = { axis, center: rest[axis], sign: Math.sign(raw.axes[axis] - rest[axis]) }
    warning = ''
    if (name === 'steer' || name === 'lookX' || name === 'lookY') {
      if (axis < 0 || Math.abs(rest[axis]) > 0.45) return
      if (
        [layout.steer, layout.gas, layout.brake, layout.lookX].some(
          (p) => p && 'axis' in p && p.axis === axis,
        )
      ) {
        warning = tr('这个方向已分配，请换一个')
        return
      }
      layout[name] = channel
    } else if ((name === 'gas' || name === 'brake') && axis >= 0) {
      const other = layout.gas
      if (
        axis === layout.steer?.axis ||
        (other && 'axis' in other && axis === other.axis && channel.sign === other.sign)
      ) {
        warning = tr('这个方向已分配，请换一个')
        return
      }
      layout[name] = channel
    } else {
      if (button < 0) return
      if (occupied(button)) {
        warning = tr('这个按键已分配，请换一个')
        return
      }
      if (name === 'gas' || name === 'brake') layout[name] = { button }
      else if (name === 'rear') layout.rear = button
      else keys[name] = button
    }
    step++
    releasing = true
  }
  return {
    sample,
    skip() {
      if (step >= 3 && step < steps.length && !releasing) {
        warning = ''
        step++
      }
    },
    status: () => ({
      step,
      optional: step >= 3 && !releasing,
      instruction: warning || (releasing ? tr('松开按键与扳机，让摇杆回中') : steps[step]?.[1]),
    }),
  }
}

export function layoutFits(layout: Layout | null, pad: Hardware) {
  const axis = (s: Axis) =>
    Number.isInteger(s.axis) &&
    s.axis >= 0 &&
    s.axis < pad.axes.length &&
    Number.isFinite(s.center) &&
    Math.abs(s.center) <= 1 &&
    Math.abs(s.sign) === 1
  const button = (b: number) => Number.isInteger(b) && b >= 0 && b < pad.buttons.length
  const pedal = (p: Pedal) => p && typeof p === 'object' && ('axis' in p ? axis(p) : button(p.button))
  return !!(
    layout?.steer &&
    axis(layout.steer) &&
    (layout.lookX === undefined || (layout.lookX && axis(layout.lookX))) &&
    (layout.lookY === undefined || (layout.lookY && axis(layout.lookY))) &&
    (layout.rear === undefined || button(layout.rear)) &&
    pedal(layout.gas) &&
    pedal(layout.brake) &&
    layout.keys &&
    typeof layout.keys === 'object' &&
    Object.values(layout.keys).every(button)
  )
}
