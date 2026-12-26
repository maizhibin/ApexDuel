import './style.css'
import './paddock.css'
import './camera.css'
import './guide.css'
import { type Circuit, circuits } from './game/circuit.ts'
import { makeRace, type Player, stepRace, timeStep } from './game/race.ts'
import { makeSound } from './game/sound.ts'
import { defaults, type Model, type Rules } from './game/vehicles.ts'
import { makeStudio } from './render/showroom.ts'
import { makeView } from './render/view.ts'
import { controls } from './ui/controls.ts'
import { type Modal, renderDialog, vehicleInfo } from './ui/dialogs.ts'
import { el, makeHUD, setCamera, setIcon } from './ui/hud.ts'
import { icon } from './ui/icons.ts'

async function run() {
  const canvas = el<HTMLCanvasElement>('track')
  const dialog = el<HTMLDialogElement>('dialog')
  const setup = el<HTMLButtonElement>('setup')
  const fullscreen = el<HTMLButtonElement>('fullscreen')
  const soundButton = el<HTMLButtonElement>('sound')
  const guideButton = el<HTMLButtonElement>('guide')
  const audio = makeSound()
  let race = makeRace(circuits[0], 3, defaults)
  let slot: Player = 0
  let studio: ReturnType<typeof makeStudio> | undefined
  let modal: Modal | null = null
  let accumulator = 0
  let previous = performance.now()
  let frame = 0
  let returnToPause = false
  const hud = makeHUD()
  // Keep each local driver's view independent of car selection and race restarts.
  const onboard = [true, false]
  let guide = true
  try {
    guide = localStorage.getItem('apex.guide') !== 'off'
    for (const id of [0, 1]) {
      const saved = localStorage.getItem(`apex.view.${id}`)
      if (saved === 'cockpit' || saved === 'chase') onboard[id] = saved === 'cockpit'
    }
  } catch {
    // Storage can be unavailable when opening the standalone file.
  }
  guideButton.innerHTML = `${icon('guide')}<span>引导线</span>`
  function guideState() {
    guideButton.setAttribute('aria-pressed', String(guide))
    guideButton.title = `${guide ? '关闭' : '开启'}最佳路线引导线 (L)`
  }
  guideState()
  setIcon(soundButton, 'volume', '关闭声音')
  setIcon(fullscreen, 'expand', '进入全屏')
  fullscreen.hidden = !document.fullscreenEnabled
  await document.fonts.load('italic 900 24px Barlow')
  const view = await makeView(canvas, race.circuit, [el('mirror-0'), el('mirror-1')])
  const { keys, release } = controls(
    () => !modal && race.phase !== 'finished',
    () => {
      if (race.phase === 'grid') hud(race, keys)
    },
    () => race.rules.mode === 'solo',
  )

  function preview(model: Model) {
    const { info, bars } = vehicleInfo(model)
    el('vehicle-info').innerHTML = info
    el('performance').innerHTML = bars
    studio ??= makeStudio()
    studio.show(el('studio'), model, view.preview(slot, model))
  }

  function render() {
    hud(race, keys)
    view.draw(race, onboard, guide)
    audio.update(race, keys, !!modal, onboard)
  }
  function openMenu(name: Modal) {
    cancelAnimationFrame(frame)
    returnToPause = name === 'help' && modal === 'pause'
    modal = name
    release()
    audio.update(race, keys, true, onboard)
    dialog.dataset.mode = name
    dialog.innerHTML = renderDialog(name, race, slot, guide)
    if (!dialog.open) dialog.showModal()
    if (name === 'garage') preview(race.cars[slot].model)
    dialog
      .querySelector<HTMLElement>(name === 'setup' || name === 'garage' ? 'input:checked' : '.action')
      ?.focus({ preventScroll: true })
    dialog.scrollTop = 0
  }
  function closeMenu() {
    if (returnToPause) {
      openMenu('pause')
      return
    }
    if (modal === 'garage') view.cancelPreview()
    if (modal === 'result') {
      prepare('grid')
      return
    }
    modal = null
    dialog.close()
    canvas.focus({ preventScroll: true })
    previous = performance.now()
    if (race.phase !== 'grid') {
      audio.unlock()
      frame = requestAnimationFrame(loop)
    }
  }
  function prepare(
    phase: 'grid' | 'countdown',
    circuit: Circuit = race.circuit,
    laps = race.laps,
    rules: Rules = race.rules,
  ) {
    cancelAnimationFrame(frame)
    if (phase === 'countdown') audio.unlock()
    if (modal || phase === 'grid') release()
    modal = null
    returnToPause = false
    dialog.close()
    canvas.focus({ preventScroll: true })
    race = makeRace(circuit, laps, rules)
    race.phase = phase
    accumulator = 0
    render()
    previous = performance.now()
    if (phase === 'countdown') frame = requestAnimationFrame(loop)
  }
  function toggle() {
    if (modal === 'pause') closeMenu()
    else if (modal === 'result') prepare('countdown')
    else if (!modal && race.phase === 'grid') prepare('countdown')
    else if (!modal) openMenu('pause')
  }
  function pauseOnLeave() {
    release()
    if (!modal && (race.phase === 'racing' || race.phase === 'countdown')) openMenu('pause')
  }
  setup.onclick = () => openMenu('setup')
  el('ai-settings').onclick = () => {
    openMenu('setup')
    dialog.querySelector<HTMLElement>('input[name="opponents"]:checked')?.focus()
  }
  for (const mode of ['solo', 'duel'] as const) {
    el(mode).onclick = () => {
      if (race.phase === 'grid' && mode !== race.rules.mode)
        prepare('grid', race.circuit, race.laps, { ...race.rules, mode })
    }
  }
  function switchCamera(id: Player) {
    if (modal || id >= race.humans || race.phase === 'finished') return
    onboard[id] = !onboard[id]
    setCamera(id, onboard[id])
    try {
      localStorage.setItem(`apex.view.${id}`, onboard[id] ? 'cockpit' : 'chase')
    } catch {
      // Keep the selection for the current session.
    }
    canvas.focus({ preventScroll: true })
    if (race.phase === 'grid') render()
  }
  function setGuide(active: boolean) {
    if (active === guide) return
    guide = active
    guideState()
    try {
      localStorage.setItem('apex.guide', active ? 'on' : 'off')
    } catch {
      // The switch still works without persistent storage.
    }
  }
  function toggleGuide() {
    if (modal || race.phase === 'finished') return
    setGuide(!guide)
    canvas.focus({ preventScroll: true })
    if (race.phase === 'grid') render()
  }
  guideButton.onclick = toggleGuide
  for (const id of [0, 1] as const) {
    setCamera(id, onboard[id])
    el(`camera-${id}`).onclick = () => switchCamera(id)
    el(`garage-${id}`).onclick = () => {
      slot = id
      openMenu('garage')
    }
  }
  el('help').onclick = () => openMenu('help')
  el('pause').onclick = toggle
  el('start').onclick = toggle
  soundButton.onclick = () => {
    const active = audio.toggle()
    setIcon(soundButton, active ? 'volume' : 'mute', active ? '关闭声音' : '开启声音')
    audio.update(race, keys, !!modal, onboard)
  }
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      fullscreen.title = '浏览器未允许全屏'
    }
  }
  document.addEventListener('fullscreenchange', () => {
    const full = !!document.fullscreenElement
    setIcon(fullscreen, full ? 'shrink' : 'expand', full ? '退出全屏' : '进入全屏')
  })
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeMenu()
  })
  dialog.addEventListener('click', (event) => {
    const cmd = (event.target as Element).closest<HTMLButtonElement>('[data-cmd]')?.dataset.cmd
    if (cmd === 'close') closeMenu()
    if (cmd === 'start') prepare('countdown')
    if (cmd === 'grid') prepare('grid')
    if (cmd === 'help') openMenu('help')
  })
  dialog.addEventListener('change', (event) => {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) return
    if (modal === 'pause' && target.name === 'guide') {
      setGuide(target.checked)
      view.draw(race, onboard, guide)
    }
    if (modal === 'garage') preview(target.value as Model)
    if (modal === 'setup' && target.name === 'opponents') {
      el<HTMLFieldSetElement>('difficulty-field').disabled = target.value === '0'
    }
  })
  dialog.addEventListener('submit', (event) => {
    event.preventDefault()
    const data = new FormData(event.target as HTMLFormElement)
    const rules: Rules = { ...race.rules, vehicles: [...race.rules.vehicles] }
    if (modal === 'garage') {
      rules.vehicles[slot] = data.get('vehicle') as Model
      prepare('grid', race.circuit, race.laps, rules)
    } else if (modal === 'setup') {
      setGuide(data.has('guide'))
      if (rules.mode === 'solo') {
        rules.opponents = Number(data.get('opponents')) as Rules['opponents']
      } else rules.duelOpponents = Number(data.get('opponents')) as Rules['duelOpponents']
      if (data.has('difficulty')) rules.difficulty = data.get('difficulty') as Rules['difficulty']
      prepare('grid', circuits[Number(data.get('layout'))], Number(data.get('laps')), rules)
    }
  })

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.altKey || event.ctrlKey) return
    if (!event.repeat && !event.isComposing && event.code === 'KeyL') toggleGuide()
    if (!event.repeat && !event.isComposing && (event.code === 'KeyC' || event.code === 'KeyM'))
      switchCamera(event.code === 'KeyC' ? 0 : 1)
    if (event.code === 'Escape' && !modal && !event.repeat && race.phase !== 'grid') {
      event.preventDefault()
      openMenu('pause')
    }
    if (event.code !== 'Space') return
    // Space belongs to the game after a dialog restores focus to its opener.
    // While a dialog is open keep native form and button keyboard controls.
    if (modal) return
    event.preventDefault()
    if (!event.repeat) toggle()
  })
  window.addEventListener('blur', pauseOnLeave)
  canvas.addEventListener('webglcontextlost', pauseOnLeave)
  canvas.addEventListener('webglcontextrestored', render)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseOnLeave()
  })
  new ResizeObserver(() => {
    view.resize()
    view.draw(race, onboard, guide)
  }).observe(canvas)

  render()
  // Prime the separate studio in the background only when waiting on the
  // starting grid. Racing and the standalone build don't depend on priming.
  window.requestIdleCallback?.(() => {
    if (studio || modal || race.phase !== 'grid' || document.hidden) return
    studio = makeStudio()
    void studio.warm(view.preview(0, race.cars[0].model))
  })
  function loop(now: number) {
    if (modal || race.phase === 'grid') return
    const delta = Math.max(0, (now - previous) / 1000)
    previous = now
    accumulator += Math.min(delta, 0.25)
    while (accumulator >= timeStep) {
      stepRace(race, keys)
      accumulator -= timeStep
    }
    render()
    if (race.phase === 'finished') openMenu('result')
    else frame = requestAnimationFrame(loop)
  }
}

run().catch((error) => {
  console.error(error)
  el('loading').innerHTML =
    '<span>赛道加载失败，请使用支持 WebGL 2 的浏览器并开启硬件加速。</span><button class="secondary" type="button">重试</button>'
  el('loading')
    .querySelector('button')
    ?.addEventListener('click', () => location.reload())
})
