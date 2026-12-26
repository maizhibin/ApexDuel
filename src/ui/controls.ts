import { idleControls, type Player } from '../game/race.ts'

type Action = 'brake' | 'gas' | 'left' | 'right'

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

export function controls(canDrive: () => boolean, changed: () => void, solo: () => boolean) {
  const keys = [idleControls(), idleControls()] as const
  const pressed = new Map<string, [Player, Action]>()
  function sync() {
    for (const k of keys) Object.assign(k, idleControls())
    for (const [id, action] of pressed.values()) keys[solo() ? 0 : id][action] = true
    changed()
  }
  function release() {
    pressed.clear()
    sync()
  }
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
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.player .key')) {
    const id = Number(btn.dataset.id) as Player
    const action = btn.dataset.action as Action
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !canDrive()) return
      e.preventDefault()
      btn.setPointerCapture(e.pointerId)
      pressed.set(String(e.pointerId), [id, action])
      sync()
    })
    function up(e: PointerEvent) {
      if (pressed.delete(String(e.pointerId))) sync()
    }
    btn.addEventListener('pointerup', up)
    btn.addEventListener('pointercancel', up)
    btn.addEventListener('lostpointercapture', up)
    btn.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  return { keys, release }
}
