import {
  buttons,
  type Command,
  calibration,
  cameraButtons,
  commands,
  type DeviceMode,
  drivingInput,
  layoutFits,
  type Reading,
  readPad,
  standard,
} from '../game/gamepad.ts'
import type { Player, Race } from '../game/race.ts'
import { pick, tr } from '../i18n.ts'
import type { Inputs } from './controls.ts'
import { feedback } from './rumble.ts'

const players = [0, 1] as const
function device(raw: Gamepad) {
  const name = `apex.mapping.${raw.id}.${raw.axes.length}.${raw.buttons.length}`
  let layout = raw.mapping === 'standard' ? standard : undefined
  if (!layout) {
    try {
      const saved = JSON.parse(localStorage.getItem(name) ?? 'null')
      if (layoutFits(saved, raw)) layout = saved
    } catch {
      // A raw device can always be set up again.
    }
  }
  return {
    raw,
    name,
    layout,
    motor: feedback(raw.vibrationActuator),
    held: 0,
    cameraTaps: [] as number[],
    repeatAt: 0,
    engaged: false,
    blocked: false,
    rearBlocked: false,
    lookBlocked: false,
    input: undefined as Reading | undefined,
  }
}
type Device = ReturnType<typeof device>
const arrows = (1 << buttons.up) | (1 << buttons.down) | (1 << buttons.left) | (1 << buttons.right)
const nextView = 1 << buttons.camera
const cameraMask = nextView | (1 << buttons.previous)
const cameraInterval = 16
function sampleCamera(pad: Device, held: number, baseline = false) {
  const edge = held & ~pad.held & cameraMask
  // A single sample reporting both directions must not switch twice and end
  // up back where it started. Distinct taps can span consecutive frames.
  if (baseline) pad.cameraTaps.length = 0
  else if (edge) pad.cameraTaps.push(edge & nextView ? nextView : edge)
  pad.held = (pad.held & ~cameraMask) | (held & cameraMask)
}
function presses(pad: Device, held: number, now: number, navigating: boolean) {
  sampleCamera(pad, held)
  let edge = (held & ~pad.held) | (pad.cameraTaps.shift() ?? 0)
  pad.held = held
  if (edge & arrows) pad.repeatAt = now + 390
  else if (navigating && held & arrows && now >= pad.repeatAt) {
    edge |= held & arrows
    pad.repeatAt = now + 90
  }
  return edge
}
type Hooks = {
  race: () => Race
  driving: () => boolean
  command: (id: Player, action: Command) => void
  disconnect: (id: Player) => void
}

export function gamepads(inputs: Inputs, hooks: Hooks) {
  const devices = new Map<number, Device>()
  const slots: (Device | undefined)[] = []
  let humans = hooks.race().humans
  let supported = typeof navigator.getGamepads === 'function'
  let setup: { device: Device; wizard: ReturnType<typeof calibration> } | undefined
  let inspectAt = 0
  let revision = 0
  let cameraTimer = 0

  // Gamepad buttons expose levels. A short tap (or a release between two
  // taps) can fit entirely between slow frames. Only sample camera keys in
  // that gap. All commands, driving inputs and DOM updates stay on the frame.
  function betweenFrames(baseline = false) {
    if (document.hidden || !document.hasFocus() || setup || !hooks.driving()) return
    let raw: (Gamepad | null)[]
    try {
      raw = navigator.getGamepads()
    } catch {
      return // The next normal scan handles revoked permissions.
    }
    for (const pad of slots) {
      if (!pad?.layout) continue
      const item = raw[pad.raw.index]
      if (item?.connected && item.id === pad.raw.id)
        sampleCamera(pad, cameraButtons(item, pad.layout, pad.held), baseline)
    }
    cameraTimer = window.setTimeout(betweenFrames, cameraInterval)
  }

  // A dialog can close between polls, or inside the menu poll itself.
  // Ignore its held camera keys and catch new taps before the first frame.
  function resumeCameras() {
    window.clearTimeout(cameraTimer)
    if (slots.some((pad) => pad?.layout)) betweenFrames(true)
  }

  function release() {
    window.clearTimeout(cameraTimer)
    if (setup) revision++
    for (const pad of devices.values()) {
      pad.cameraTaps.length = 0
      // A stick or trigger held in the preview must return to neutral, but
      // the first fresh press after the dialog closes should work immediately.
      pad.blocked = !pad.input || pad.engaged || setup?.device === pad
      pad.rearBlocked = !!pad.input?.rear
      pad.lookBlocked = !!(pad.input?.lookX || pad.input?.lookY)
      pad.motor.stop()
    }
    setup = undefined
  }
  // Preserve occupied seats across holes, hot-plug and identical model names.
  // An explicit choice swaps controllers; it never drives both cars at once.
  function assign(id?: Player, requested?: Device) {
    // Solo can borrow P2's only controller. Restore a fixed P2 seat on return,
    // without ever reassigning P1's live input when P2 disconnects mid-race.
    const returning = humans === 1 && hooks.race().humans === 2
    humans = hooks.race().humans
    const next = players.map((p) => {
      const pad = slots[p]
      return inputs.allowed(p, 'pad') && pad && devices.get(pad.raw.index) === pad ? pad : undefined
    })
    if (id !== undefined && requested && inputs.allowed(id, 'pad')) {
      const other = id === 0 ? 1 : 0
      if (next[other] === requested) next[other] = next[id]
      next[id] = requested
    }
    const free = [...devices.values()].filter((d) => !next.includes(d))
    free.sort((a, b) => Number(!!b.layout) - Number(!!a.layout))
    const order =
      inputs.prefs[1].mode === 'pad' && inputs.prefs[0].mode !== 'pad' ? ([1, 0] as const) : players
    for (const p of order) {
      if (next[p] || !inputs.allowed(p, 'pad')) continue
      const other = p === 0 ? 1 : 0
      if (free.length) next[p] = free.shift()
      else if (
        (id === p || (returning && p === 1)) &&
        inputs.prefs[p].mode === 'pad' &&
        inputs.prefs[other].mode === 'auto'
      ) {
        next[p] = next[other]
        next[other] = undefined
      }
    }
    for (const p of players) {
      const before = slots[p]
      if (before !== next[p]) {
        if (before) before.cameraTaps.length = 0
        before?.motor.stop()
        if (inputs.active[p] === 'pad') inputs.release(p)
        slots[p] = next[p]
        const layout = next[p]?.layout
        inputs.connected(p, !!layout, !!layout && layout !== standard)
        const hint = document.querySelector(`#panel-${p} .pad-hint span`)
        if (hint) hint.textContent = next[p] ? `${(next[p]?.raw.index ?? 0) + 1}` : ''
      }
    }
    inputs.refresh()
    const button = document.getElementById('inputs')
    if (button) {
      button.dataset.count = String(devices.size)
      button.title = devices.size
        ? `${pick('操控设置 ·', 'Controls ·')} ${devices.size} ${pick('只手柄已连接', devices.size === 1 ? 'gamepad connected' : 'gamepads connected')}`
        : tr('操控设置 · 手柄、键盘与触控')
    }
    revision++
  }
  function setMode(id: Player, mode: DeviceMode, index?: number) {
    inputs.setMode(id, mode)
    assign(id, index === undefined ? undefined : devices.get(index))
  }
  function lost(index: number) {
    const pad = devices.get(index)
    if (!pad) return
    const id = players.find((p) => slots[p] === pad)
    const driving = id !== undefined && inputs.active[id] === 'pad'
    pad.motor.stop()
    if (setup?.device === pad) setup = undefined
    devices.delete(index)
    assign()
    if (id !== undefined && driving) hooks.disconnect(id)
  }
  function scan(now: number) {
    if (!supported || (!devices.size && now < inspectAt)) return
    inspectAt = now + 180
    let raw: (Gamepad | null)[]
    try {
      raw = navigator.getGamepads()
    } catch {
      // A frame with gamepad permissions denied must still support touch/keys.
      supported = false
      for (const i of devices.keys()) lost(i)
      revision++
      return
    }
    for (const [i, pad] of devices) {
      if (!raw[i]?.connected || raw[i]?.id !== pad.raw.id) lost(i)
    }
    let changed = false
    for (const item of raw) {
      if (!item?.connected) continue
      const existing = devices.get(item.index)
      if (existing) existing.raw = item
      else {
        devices.set(item.index, device(item))
        changed = true
      }
    }
    if (changed) assign()
  }
  window.addEventListener('gamepadconnected', () => {
    inspectAt = 0
  })
  window.addEventListener('gamepaddisconnected', (e) => lost(e.gamepad.index))

  function configure(id: Player) {
    const pad = slots[id]
    if (!pad) return
    setup = { device: pad, wizard: calibration(pad.raw) }
    revision++
  }
  function poll(now: number) {
    window.clearTimeout(cameraTimer)
    if (document.hidden || !document.hasFocus()) return
    scan(now)
    if (setup) {
      const { device: pad, wizard } = setup
      const result = wizard.sample(pad.raw)
      if (result && layoutFits(result, pad.raw)) {
        pad.layout = result
        pad.blocked = true
        setup = undefined
        try {
          localStorage.setItem(pad.name, JSON.stringify(result))
        } catch {
          // In-memory bindings still work on the standalone page.
        }
        for (const p of players) if (slots[p] === pad) inputs.connected(p, true, true)
        revision++
      }
      return
    }
    let action: [Player, Command] | undefined
    const driving = hooks.driving()
    if (driving && slots.some((pad) => pad?.layout))
      cameraTimer = window.setTimeout(betweenFrames, cameraInterval)
    let guide = false
    for (const id of players) {
      const pad = slots[id]
      if (!pad?.layout) continue
      const prefs = inputs.prefs[id]
      const state = readPad(pad.raw, pad.layout, prefs, pad.held)
      const connecting = !pad.input
      pad.input = state
      const edge = presses(pad, state.held, now, !driving)
      const input = drivingInput(state, driving && hooks.race().phase !== 'grid')
      // A held preview must not leak through pause or prevent a fresh throttle press.
      if (!driving || !state.rear) pad.rearBlocked = state.rear
      if (!driving || !(state.lookX || state.lookY)) pad.lookBlocked = !!(state.lookX || state.lookY)
      if (pad.rearBlocked) input.rear = false
      if (pad.lookBlocked) {
        input.lookX = 0
        input.lookY = 0
      }
      const amount = Math.max(Math.abs(input.axis ?? 0), state.gas, state.brake)
      const wasEngaged = pad.engaged
      pad.engaged = amount > (wasEngaged ? 0.012 : 0.045)
      // Switching to keys or touch while holding RT requires releasing the old
      // input before it can claim the seat again. Stick noise cannot steal it.
      if (!driving || (wasEngaged && inputs.active[id] !== 'pad')) pad.blocked = pad.engaged
      if (amount < 0.012) pad.blocked = false
      if (driving) inputs.fromPad(id, input, (pad.engaged && !wasEngaged) || !!edge, pad.blocked)
      // Waking a controller during a pause must not click "Continue".
      if (!edge || (connecting && !driving)) continue
      for (const key of commands) {
        if (!(edge & (1 << buttons[key]))) continue
        if (driving && hooks.race().phase === 'racing' && (key === 'confirm' || key === 'back')) {
          const pair = (1 << buttons.confirm) | (1 << buttons.back)
          if (!connecting && !pad.blocked && (state.held & pair) !== pair)
            inputs.change(id, key === 'confirm' ? 1 : -1, 'pad')
          continue
        }
        // Independent buttons are never dropped if both players press in the
        // same frame. Shared toggles and menu navigation fire just once.
        if (driving && (key === 'camera' || key === 'previous' || key === 'lights'))
          hooks.command(id, key)
        else if (driving && key === 'guide') guide = true
        else if (!action || key === 'menu') action = [id, key]
      }
    }
    // Even a pad explicitly excluded from driving can navigate back to
    // device settings. It must not interfere with another driver's race.
    for (const pad of devices.values()) {
      if (slots.includes(pad) || !pad.layout) continue
      const connecting = !pad.input
      pad.input = readPad(pad.raw, pad.layout, inputs.prefs[0], pad.held)
      const pressed = presses(pad, pad.input.held, now, !driving)
      if (!pressed || action || (connecting && !driving)) continue
      const key = commands.find((k) => pressed & (1 << buttons[k]))
      if (key && (!driving || key === 'devices')) action = [0, key]
    }
    if (guide) hooks.command(0, 'guide')
    if (action) hooks.command(...action)
  }

  function road(now: number) {
    const race = hooks.race()
    for (const id of players) {
      const pad = slots[id]
      if (!pad) continue
      if (inputs.active[id] !== 'pad' || race.phase !== 'racing') pad.motor.stop()
      else pad.motor.update(race.cars[id], inputs.prefs[id].vibration, now)
    }
  }
  return {
    slots,
    devices,
    poll,
    road,
    assign,
    resumeCameras,
    release,
    setMode,
    configure,
    get wizard() {
      return setup?.wizard
    },
    get supported() {
      return supported
    },
    get revision() {
      return revision
    },
    cancel() {
      setup = undefined
      revision++
    },
  }
}
export type Pads = ReturnType<typeof gamepads>
