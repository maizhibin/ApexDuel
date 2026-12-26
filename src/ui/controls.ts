import { clamp } from '../game/circuit.ts'
import { type DeviceMode, type Source, settingsFor } from '../game/gamepad.ts'
import { type Controls, idleControls, type Player } from '../game/race.ts'

type Action = 'brake' | 'gas' | 'left' | 'right'
type Input = Action | number | null

const bindings: Record<string, [Player, Action]> = {
  KeyW: [0, 'gas'],
  KeyS: [0, 'brake'],
  KeyA: [0, 'left'],
  KeyD: [0, 'right'],
  ArrowUp: [1, 'gas'],
  ArrowDown: [1, 'brake'],
  ArrowLeft: [1, 'left'],
  ArrowRight: [1, 'right'],
}
const paddles: Record<string, [Player, -1 | 1]> = {
  KeyQ: [0, -1],
  KeyE: [0, 1],
  KeyO: [1, -1],
  KeyP: [1, 1],
}

// Small thumb movements near centre should not pull the car off a straight.
export function steeringAxis(offset: number, diameter: number) {
  const travel = clamp((Math.abs(offset) / diameter - 0.04) / 0.32, 0, 1)
  return travel === 0 ? 0 : Math.sign(offset) * travel * (0.65 + 0.35 * travel)
}

function pedalAt(pedals: HTMLElement, brake: HTMLElement, gas: HTMLElement, e: PointerEvent) {
  const { clientX: x, clientY: y } = e
  const pad = pedals.getBoundingClientRect()
  // Allow some thumb drift, but release both pedals when dragged off the pad.
  const margin = 12
  if (x < pad.left - margin || x > pad.right + margin || y < pad.top - margin || y > pad.bottom + margin)
    return null
  const a = brake.getBoundingClientRect()
  const b = gas.getBoundingClientRect()
  // The pedals stack vertically in very narrow split-screen views.
  const braking = a.top >= b.bottom ? y >= (a.top + b.bottom) / 2 : x <= (a.right + b.left) / 2
  return braking ? 'brake' : 'gas'
}

export function controls(canDrive: () => boolean, solo: () => boolean, manual: (id: Player) => boolean) {
  const keys = [idleControls(), idleControls()] as const
  const prefs = ([0, 1] as const).map((id) => {
    try {
      return settingsFor(JSON.parse(localStorage.getItem(`apex.input.${id}`) ?? '{}'))
    } catch {
      return settingsFor()
    }
  })
  function save(id: Player) {
    try {
      localStorage.setItem(`apex.input.${id}`, JSON.stringify(prefs[id]))
    } catch {
      // Preferences also work in memory when storage is blocked.
    }
  }
  const active: Source[] = []
  const ready = [false, false]
  const coarse = matchMedia('(any-pointer: coarse)')
  const touch = () => navigator.maxTouchPoints > 0 || coarse.matches
  const pressed = new Map<string | number, [Player, Input]>()
  const pads = [...document.querySelectorAll<HTMLElement>('.player .keys')].map((pad) => {
    const find = (selector: string) => pad.querySelector(selector) as HTMLElement
    return {
      pad,
      panel: pad.closest('.player') as HTMLElement,
      id: Number(pad.dataset.id) as Player,
      stick: find('.joystick'),
      pedals: find('.pedals'),
      brake: find('.brake'),
      gas: find('.gas'),
      buttons: [...pad.querySelectorAll<HTMLButtonElement>('.key')],
    }
  })
  function clear(id: Player) {
    Object.assign(keys[id], idleControls(), {
      axis: undefined,
      pedal: undefined,
      pad: false,
      blockReverse: false,
    })
  }
  function sync() {
    for (const { id } of pads) if (active[id] !== 'pad') clear(id)
    for (const [id, action] of pressed.values()) {
      const k = keys[id]
      if (typeof action === 'number') k.axis = action
      else if (action) k[action] = true
    }
    for (const { id, stick, buttons } of pads) {
      if (active[id] === 'pad') continue
      const k = keys[id]
      if (k.brake) k.gas = false
      if (k.axis !== undefined) {
        k.left = k.axis < 0
        k.right = k.axis > 0
      }
      const axis = k.axis ?? Number(k.right) - Number(k.left)
      stick.style.setProperty('--axis', String(axis))
      stick.setAttribute('aria-valuenow', String(Math.round(axis * 100)))
      stick.classList.toggle('down', k.axis !== undefined)
      for (const button of buttons) button.classList.toggle('down', k[button.dataset.action as Action])
    }
  }
  function release(player?: Player) {
    for (const [source, [id]] of pressed)
      if (player === undefined || id === player) pressed.delete(source)
    for (const { id } of pads)
      if (player === undefined || id === player) {
        clear(id)
        keys[id].change = undefined
      }
    sync()
  }
  function allowed(id: Player, source: Source) {
    const mode = prefs[id].mode
    return !(id && solo()) && (mode === source || mode === 'auto' || (mode === 'pad' && !ready[id]))
  }
  function virtual(id: Player) {
    return active[id] === 'touch' || (active[id] === 'keyboard' && prefs[id].mode === 'auto' && touch())
  }
  function refresh() {
    document.body.toggleAttribute(
      'data-touch',
      touch() || active[0] === 'touch' || (!solo() && active[1] === 'touch'),
    )
    document.body.toggleAttribute(
      'data-gamepad',
      active[0] === 'pad' || (!solo() && active[1] === 'pad'),
    )
    for (const { id, panel } of pads) {
      panel.dataset.input = active[id]
      panel.toggleAttribute('data-virtual', virtual(id))
      const key = panel.querySelector('.camera-switch kbd')
      if (key) key.textContent = active[id] === 'pad' ? 'Y' : id === 0 ? 'C' : 'M'
    }
  }
  function select(id: Player, source: Source) {
    if (source === active[id]) return
    release(id)
    active[id] = source
    refresh()
  }
  // Queue one edge, even if a tap ends before the next physics tick. Never
  // carry that request over a pause, seat change or switch of input device.
  function change(id: Player, direction: -1 | 1, source: Source) {
    if (!canDrive() || !manual(id) || !allowed(id, source)) return
    select(id, source)
    keys[id].change ??= direction
  }
  function fallback(id: Player) {
    const mode = prefs[id].mode
    select(
      id,
      mode === 'pad' && ready[id]
        ? 'pad'
        : mode === 'keyboard' || mode === 'touch'
          ? mode
          : touch()
            ? 'touch'
            : 'keyboard',
    )
  }
  function setMode(id: Player, mode: DeviceMode) {
    prefs[id].mode = mode
    save(id)
    fallback(id)
  }
  function connected(id: Player, bound: boolean, calibrated = false) {
    ready[id] = bound
    pads[id].panel.toggleAttribute('data-calibrated', calibrated)
    if (active[id] === 'pad' || prefs[id].mode === 'pad') fallback(id)
  }
  function fromPad(id: Player, data: Controls, take: boolean) {
    if (!allowed(id, 'pad') || !canDrive()) return
    if (take) select(id, 'pad')
    if (active[id] === 'pad') Object.assign(keys[id], data)
  }
  for (const { id } of pads) fallback(id)
  coarse.addEventListener('change', () => {
    for (const { id } of pads) if (active[id] !== 'pad') fallback(id)
    refresh()
  })
  matchMedia('(orientation: portrait)').addEventListener('change', () => {
    for (const source of pressed.keys()) if (typeof source === 'number') pressed.delete(source)
    for (const { id } of pads) if (active[id] === 'touch') keys[id].change = undefined
    sync()
  })
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || !canDrive()) return
    if (paddles[e.code]) {
      const [owner, direction] = paddles[e.code]
      if (!e.repeat) change(solo() ? 0 : owner, direction, 'keyboard')
      return
    }
    if (!bindings[e.code]) return
    e.preventDefault()
    if (e.repeat) return
    const [owner, action] = bindings[e.code]
    const id = solo() ? 0 : owner
    if (!allowed(id, 'keyboard')) return
    select(id, 'keyboard')
    pressed.set(e.code, [id, action])
    sync()
  })
  window.addEventListener('keyup', (e) => {
    if (pressed.delete(e.code)) sync()
  })
  for (const { pad, id, stick, pedals, brake, gas } of pads) {
    function steer(e: PointerEvent) {
      const rect = stick.getBoundingClientRect()
      return steeringAxis(e.clientX - rect.left - rect.width / 2, rect.width)
    }
    function down(e: PointerEvent) {
      if ((e.pointerType === 'mouse' && e.button !== 0) || !canDrive()) return
      if ((e.target as Element).closest('.pad-hint')) return
      const source = virtual(id) || e.pointerType === 'touch' ? 'touch' : 'keyboard'
      if (!allowed(id, source)) return
      const paddle = (e.target as Element).closest<HTMLElement>('[data-shift]')
      if (paddle) {
        e.preventDefault()
        change(id, paddle.dataset.shift === 'up' ? 1 : -1, source)
        return
      }
      select(id, source)
      const target = e.target as HTMLElement
      let action: Input
      const rect = stick.getBoundingClientRect()
      if (
        stick.contains(target) ||
        (source === 'touch' &&
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom)
      ) {
        if (keys[id].axis !== undefined) return
        action = steer(e)
      } else if (source === 'touch') {
        action = pedalAt(pedals, brake, gas, e)
        if (!action) return
      } else {
        action = target.closest<HTMLElement>('.key')?.dataset.action as Action
        if (!action) return
      }
      e.preventDefault()
      pad.setPointerCapture(e.pointerId)
      pressed.set(e.pointerId, [id, action])
      sync()
    }
    pad.addEventListener('pointerdown', down)
    // On a touchscreen the first tap on the race surface brings the controls
    // back and can operate a pedal immediately, without opening a menu.
    document.getElementById('track')?.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch' || active[id] === 'touch') return
      const bounds = pads[id].panel.getBoundingClientRect()
      if (event.clientX >= bounds.left && event.clientX < bounds.right) down(event)
    })
    pad.addEventListener('pointermove', (e) => {
      const contact = pressed.get(e.pointerId)
      if (!contact || contact[0] !== id || active[id] !== 'touch') return
      const action = typeof contact[1] === 'number' ? steer(e) : pedalAt(pedals, brake, gas, e)
      if (contact[1] === action) return
      contact[1] = action
      sync()
    })
    function up(e: PointerEvent) {
      if (pressed.delete(e.pointerId)) sync()
    }
    pad.addEventListener('pointerup', up)
    pad.addEventListener('pointercancel', up)
    pad.addEventListener('lostpointercapture', (e) => {
      if (e.target === pad) up(e)
    })
    pad.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  return { keys, release, prefs, active, save, setMode, connected, fromPad, refresh, allowed, change }
}
export type Inputs = ReturnType<typeof controls>
