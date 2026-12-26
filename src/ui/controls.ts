import { clamp } from '../game/circuit.ts'
import { idleControls, type Player } from '../game/race.ts'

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

export function controls(canDrive: () => boolean, solo: () => boolean) {
  const keys = [idleControls(), idleControls()] as const
  const pressed = new Map<string | number, [Player, Input]>()
  const pads = [...document.querySelectorAll<HTMLElement>('.player .keys')].map((pad) => {
    const find = (selector: string) => pad.querySelector(selector) as HTMLElement
    return {
      pad,
      id: Number(pad.dataset.id) as Player,
      stick: find('.joystick'),
      pedals: find('.pedals'),
      brake: find('.brake'),
      gas: find('.gas'),
      buttons: [...pad.querySelectorAll<HTMLButtonElement>('.key')],
    }
  })
  function sync() {
    for (const k of keys) Object.assign(k, idleControls(), { axis: undefined })
    for (const [id, action] of pressed.values()) {
      const k = keys[solo() ? 0 : id]
      if (typeof action === 'number') k.axis = action
      else if (action) k[action] = true
    }
    for (const { id, stick, buttons } of pads) {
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
  function release() {
    pressed.clear()
    sync()
  }
  const coarse = matchMedia('(any-pointer: coarse)')
  function detectTouch() {
    document.body.toggleAttribute('data-touch', navigator.maxTouchPoints > 0 || coarse.matches)
  }
  detectTouch()
  coarse.addEventListener('change', detectTouch)
  matchMedia('(orientation: portrait)').addEventListener('change', () => {
    for (const source of pressed.keys()) if (typeof source === 'number') pressed.delete(source)
    sync()
  })
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !bindings[e.code] || !canDrive()) return
    e.preventDefault()
    if (e.repeat) return
    pressed.set(e.code, bindings[e.code])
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
    pad.addEventListener('pointerdown', (e) => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || !canDrive()) return
      e.preventDefault()
      const target = e.target as HTMLElement
      let action: Input
      if (stick.contains(target)) {
        if (keys[id].axis !== undefined) return
        action = steer(e)
      } else if (pedals.contains(target) && document.body.hasAttribute('data-touch')) {
        action = pedalAt(pedals, brake, gas, e)
      } else {
        action = target.closest<HTMLElement>('.key')?.dataset.action as Action
        if (!action) return
      }
      pad.setPointerCapture(e.pointerId)
      pressed.set(e.pointerId, [id, action])
      sync()
    })
    pad.addEventListener('pointermove', (e) => {
      const contact = pressed.get(e.pointerId)
      if (!contact || contact[0] !== id || !document.body.hasAttribute('data-touch')) return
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
  return { keys, release }
}
