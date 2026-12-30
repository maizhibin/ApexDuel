import { pick, tr } from './i18n.ts'
import './style.css'
import './paddock.css'
import './camera.css'
import './guide.css'
import './conditions.css'
import './touch.css'
import './gears.css'
import './trailer.css'
import './garage.css'
import './presets.css'
import './livery.css'
import './layouts.css'
import './inputs.css'
import './trial.css'
import './cup.css'
import './share.css'
import './spotter.css'
import './language.css'
import './city.css'
import './atlas.css'
import './selection.css'
import './finish.css'
import './briefing.css'
import { type CameraMode, isCamera, nextCamera } from './game/camera.ts'
import { type Circuit, circuitFor } from './game/circuit.ts'
import { returnToRing } from './game/city-drive.ts'
import { cityLinks, cityOptions, visitMode, westLakeVisit } from './game/city-options.ts'
import {
  type Championship,
  type CupMode,
  enterCup,
  finished,
  type Series,
  scoreRound,
  stageSetup,
} from './game/cup.ts'
import { readDaily } from './game/daily.ts'
import { allDriversIn, finishShow } from './game/finish-line.ts'
import type { Command } from './game/gamepad.ts'
import { measureSetup } from './game/garage.ts'
import { liveryFor, readLivery } from './game/livery.ts'
import { makeRace, type Player, skipFinish, stepRace, timeStep } from './game/race.ts'
import { type Recording, raceRecorder } from './game/replay.ts'
import { equipment, factory, type Lamps, lampsOn, type Weather } from './game/setup.ts'
import { readShare, sharedGrid } from './game/share.ts'
import { makeSound } from './game/sound.ts'
import { trialKey } from './game/trial.ts'
import { type Model, type Rules, vehicles } from './game/vehicles.ts'
import { makeStudio } from './render/showroom.ts'
import { makeView } from './render/view.ts'
import { bindSchemes, changeSection, updateFinish } from './ui/appearance.ts'
import { briefingHidden, showBriefing } from './ui/briefing.ts'
import { forModel, liveryDraft, modelScheme, rememberLivery, withLivery } from './ui/car-liveries.ts'
import { dismissPhoto, mapAction } from './ui/city.ts'
import { controls } from './ui/controls.ts'
import { cupBook } from './ui/cup-book.ts'
import { cupMenu, cupResult } from './ui/cup-panel.ts'
import { bindDaily } from './ui/daily.ts'
import { type Modal, renderDialog, vehicleInfo } from './ui/dialogs.ts'
import { actionSpace, finishBoard } from './ui/finish-board.ts'
import { gamepads } from './ui/gamepads.ts'
import { el, makeHUD, setCamera, setIcon } from './ui/hud.ts'
import { icon } from './ui/icons.ts'
import { inputPanel } from './ui/input-panel.ts'
import { languageControls } from './ui/language.ts'
import { showLayouts } from './ui/layouts.ts'
import { padNavigation } from './ui/pad-nav.ts'
import { bindFinish } from './ui/paint-editor.ts'
import { presetBook } from './ui/preset-book.ts'
import { showPresets } from './ui/presets.ts'
import { recordBook } from './ui/records.ts'
import { replayPlayer } from './ui/replay.ts'
import { type Screen, selection } from './ui/selection.ts'
import { bindShare, sharePreview } from './ui/share.ts'
import { playTrailer } from './ui/trailer.ts'
import {
  forecast,
  type GridEdit,
  loadSettings,
  selectModel,
  settingsWriter,
  updateTuning,
} from './ui/tuning.ts'

async function run() {
  const canvas = el<HTMLCanvasElement>('track')
  const dialog = el<HTMLDialogElement>('dialog')
  const setup = el<HTMLButtonElement>('setup')
  const guideButton = el<HTMLButtonElement>('guide')
  const audio = makeSound()
  const local = loadSettings()
  const guest = visitMode(location.hash)
  let visiting = !!guest
  const initial = guest ? westLakeVisit(local.rules, guest) : local
  // A shared event or a West Lake shortcut already specifies a destination.
  // Keep screen navigation separate from the race's physics phase.
  let screen: Screen = guest || readDaily(location.hash) || readShare(location.hash) ? 'grid' : 'tracks'
  let returnToCars = false
  const writeSettings = settingsWriter()
  const presets = presetBook()
  const records = recordBook()
  const cups = cupBook(initial.rules)
  let cup: Championship | undefined
  let regularGrid: Pick<typeof initial, 'rules' | 'laps' | 'circuit'> | undefined
  function lineup(circuit: Circuit, laps: number, rules: Rules) {
    const key = rules.mode === 'trial' ? trialKey(circuit, rules) : undefined
    const history = key ? records.open(key) : undefined
    const next = makeRace(circuit, laps, rules, history?.lap, cup?.lineUp, history?.sectors)
    if (next.trial) {
      next.trial.visible = records.visible
      next.trial.bySector = records.bySector
    }
    return next
  }
  let race = lineup(initial.circuit, initial.laps, initial.rules)
  languageControls(() => (visiting && !cup ? cityLinks[race.rules.mode] : undefined))
  let draft = factory()
  let finishes: ReturnType<typeof liveryDraft>
  let syncSchemes: ReturnType<typeof bindSchemes>
  let syncColors: ReturnType<typeof bindFinish>
  let slot: Player = 0
  let studio: ReturnType<typeof makeStudio> | undefined
  let modal: Modal | 'cup' | 'briefing' | null = null
  let briefing: ReturnType<typeof showBriefing> | undefined
  let stopTrailer: (() => void) | undefined
  const trailer = el<HTMLButtonElement>('trailer')
  let accumulator = 0
  let previous = performance.now()
  let frame = 0
  let intro: HTMLElement | undefined
  function stopFrame() {
    cancelAnimationFrame(frame)
    intro?.remove()
    intro = undefined
  }
  let returnToPause = false
  const hud = makeHUD()
  // Keep each local driver's view independent of car selection and race restarts.
  const views: CameraMode[] = ['cockpit', 'chase']
  let guide = true
  try {
    guide = localStorage.getItem('apex.guide') !== 'off'
    for (const id of [0, 1]) {
      const saved = localStorage.getItem(`apex.view.${id}`)
      if (isCamera(saved)) views[id] = saved
    }
  } catch {
    // Storage can be unavailable when opening the standalone file.
  }
  guideButton.innerHTML = `${icon('guide')}<span>${tr('引导线')}</span>`
  function guideState() {
    guideButton.setAttribute('aria-pressed', String(guide))
    guideButton.title = guide
      ? pick('关闭最佳路线引导线 (L)', 'Hide racing line (L)')
      : pick('开启最佳路线引导线 (L)', 'Show racing line (L)')
  }
  guideState()
  const homeScreen = matchMedia('(display-mode: standalone), (display-mode: fullscreen)')
  const appleMobile = 'standalone' in navigator || /iPhone|iPad|iPod/.test(navigator.userAgent)
  function syncTools() {
    const full = !!document.fullscreenElement
    const installed = homeScreen.matches || ('standalone' in navigator && navigator.standalone === true)
    const native = document.fullscreenEnabled && !!document.documentElement.requestFullscreen
    for (const button of document.querySelectorAll<HTMLElement>('#fullscreen, #pause-screen')) {
      button.hidden = !full && (installed || (!native && !appleMobile))
      setIcon(
        button,
        full ? 'shrink' : 'expand',
        full ? tr('退出全屏') : native ? tr('进入全屏') : tr('全屏驾驶指南'),
      )
      // The pause menu shows the instructions inside its existing dialog.
      if (!native && button.id === 'fullscreen') button.setAttribute('aria-haspopup', 'dialog')
      button.onclick = async () => {
        if (!native && !full) return openMenu('fullscreen')
        try {
          if (full) await document.exitFullscreen()
          else await document.documentElement.requestFullscreen()
        } catch {
          if (appleMobile && !full) openMenu('fullscreen')
          else button.title = tr('浏览器未允许切换全屏')
        }
      }
    }
    for (const button of document.querySelectorAll<HTMLElement>('#sound, #pause-sound, #brief-sound')) {
      setIcon(button, audio.enabled ? 'volume' : 'mute', audio.enabled ? tr('关闭声音') : tr('开启声音'))
      button.onclick = () => {
        audio.toggle()
        syncTools()
        audio.update(race, !!modal, views)
      }
    }
  }
  // Warm the race lettering without holding the track picker on a slow font request.
  const lettering = document.fonts.load('italic 900 24px Barlow').catch(() => undefined)
  let recording: Recording | undefined
  const driving = () => screen === 'grid' && !modal && race.phase !== 'finished' && !allDriversIn(race)
  const inputs = controls(
    driving,
    () => race.humans === 1,
    (id) => race.phase === 'racing' && !!race.cars[id]?.kit.manual && race.cars[id].finish === null,
  )
  const { keys } = inputs
  const view = makeView(canvas, [el('mirror-0'), el('mirror-1')], inputs.prefs)
  const board = finishBoard(el('finish-feed'), skip)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let show: ReturnType<typeof finishShow> | undefined
  let area: ReturnType<typeof actionSpace> | undefined
  let resultStart = 0
  const replay = replayPlayer(view, () => {
    area = undefined
    drawRace()
  })
  const navigatePad = padNavigation(dialog, el('start'))
  function navigate(command: Command) {
    const before = document.activeElement
    navigatePad(command)
    if (command !== 'confirm' && document.activeElement !== before) audio.cue('tick')
  }
  const main = el('race-view')
  const home = el<HTMLButtonElement>('selection-home')
  home.title = pick('返回选赛道', 'Back to tracks')
  home.setAttribute('aria-label', home.title)
  home.onclick = () => changePage('tracks')
  const pages = selection({
    chooseTrack(index, reverse) {
      const circuit = circuitFor(index, reverse)
      if (race.circuit === circuit) return
      visiting = false
      remember({ kind: 'layout', circuit })
      prepare('grid', circuit)
    },
    chooseCar(id, model) {
      if (model === race.rules.vehicles[id]) return
      const rules: Rules = {
        ...race.rules,
        vehicles: [...race.rules.vehicles],
        setup: [...race.rules.setup],
      }
      selectModel(rules, local.liveries[id], id, model)
      remember({ kind: 'vehicle', id, vehicle: model })
      prepare('grid', race.circuit, race.raceLaps, rules)
    },
    liveries: (id) => local.liveries[id],
    display(id, host) {
      const car = race.cars[id]
      studio ??= makeStudio()
      studio.show(host, car.model, view.preview(id, car.model, car.kit.tyre, car), car.lights, 0)
    },
    garage(id, tab) {
      slot = id
      openMenu('garage', id, tab)
    },
    options: () => openMenu('setup'),
    navigate: changePage,
    start() {
      returnToCars = true
      prepare('countdown')
    },
  })
  const pads = gamepads(inputs, {
    race: () => race,
    driving,
    command: padCommand,
    disconnect(id) {
      if (!modal && (race.phase === 'racing' || race.phase === 'countdown')) {
        openMenu('pause')
        const notice = el('lost-pad')
        notice.textContent = `P${id + 1} ${pick('的手柄已断开。重新连接后按键唤醒，或在操控设置切换设备。', 'controller disconnected. Reconnect and press a button, or switch devices in Controls.')}`
        notice.hidden = false
      }
    },
  })
  let updatePanel: (() => void) | undefined
  function release() {
    inputs.release()
    pads.release()
    if (view.glance() && race.phase === 'grid') render()
  }
  function setScreen(next: Screen) {
    if (screen === 'cars' && next !== 'cars') {
      studio?.release()
      if (next === 'tracks') view.cancelPreview()
    }
    screen = next
    main.inert = screen !== 'grid'
    home.hidden = race.phase !== 'grid' || screen !== 'grid'
    document.body.dataset.screen = screen
    pages.update(next, race)
  }
  function changePage(next: Screen, restore = false) {
    if (race.phase !== 'grid' || modal || replay.active || screen === next) return
    release()
    if (!restore) {
      audio.cue(next === 'tracks' ? 'back' : 'forward')
      try {
        const state = history.state
        if (state?.screen === screen && state.from === next) history.back()
        else {
          if (state?.screen !== screen) history.replaceState({ screen }, '')
          history.pushState({ screen: next, from: screen }, '')
        }
      } catch {
        // In some standalone file viewers only in-page navigation is available.
      }
    }
    setScreen(next)
    if (next === 'grid') {
      canvas.focus({ preventScroll: true })
      pads.resumeCameras()
      render()
      warmCameras()
    } else pages.primary().focus({ preventScroll: true })
  }
  window.addEventListener('popstate', (event) => {
    const target = event.state?.screen
    if (location.hash || (target !== 'tracks' && target !== 'cars' && target !== 'grid')) return
    if (race.phase !== 'grid') return pauseOnLeave()
    if (modal) closeMenu('navigate')
    changePage(target, true)
  })
  document.addEventListener('fullscreenchange', syncTools)
  homeScreen.addEventListener('change', syncTools)
  syncTools()

  function preview(measure = true) {
    const model = el<HTMLFormElement>('garage-options').vehicle.value as Model
    updateTuning(model, race.rules.weather, draft, slot)
    const livery = liveryFor(slot, draft)
    updateFinish(livery)
    syncSchemes(model, livery, finishes.global)
    const kit = equipment(vehicles[model], draft, race.rules.weather)
    if (measure) {
      const result = measureSetup(model, race.rules.weather, draft)
      const { info, bars } = vehicleInfo(kit.profile(race.sky), result)
      el('vehicle-info').innerHTML = info
      bars(el('performance'))
    }
    studio ??= makeStudio()
    studio.show(
      el('studio'),
      model,
      view.preview(slot, model, kit.tyre, livery),
      lampsOn(draft.lamps, race.sky),
      el('tuning').hidden ? 0 : kit.lock,
    )
  }

  function drawRace() {
    if (race.firstFinish !== null && recording) {
      show ??= finishShow(race, recording)
      const after = race.ending ? Math.max(0, performance.now() - resultStart) / 1000 : 0
      const feed = show.frame(!reduce.matches, after)
      if (feed) {
        const layout = document.body.dataset.finish
        board.update(race, feed)
        if (!area || layout !== document.body.dataset.finish)
          area = actionSpace(
            canvas.getBoundingClientRect(),
            (race.ending ? dialog : board.card).getBoundingClientRect(),
            feed.pane !== undefined,
          )
        view.finish(race, views, guide, feed, area)
        return feed
      }
    }
    view.draw(race, views, guide)
  }

  function render() {
    if (replay.active) return replay.active.draw()
    hud(race, keys, cup)
    home.hidden = race.phase !== 'grid' || screen !== 'grid'
    if (screen !== 'grid') return
    const feed = drawRace()
    audio.update(race, !!modal && modal !== 'result', views, feed)
  }
  function warmCameras() {
    if (screen !== 'grid') return
    const grid = race
    const prime = () => {
      if (screen !== 'grid' || race !== grid || modal || race.phase !== 'grid' || document.hidden) return
      view.draw(grid, views, guide, true)
    }
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(prime)
    else if (grid.tour) {
      // Safari can lack the idle callback. Give the player a first frame
      // before preparing the chase camera used by the lakeside stops.
      requestAnimationFrame(() => requestAnimationFrame(prime))
    }
  }
  function openMenu(
    name: Modal | 'cup' | 'briefing',
    driver: Player = 0,
    tab: 'models' | 'tuning' | 'appearance' = 'models',
  ) {
    stopFrame()
    const prior = modal
    // Automatic pauses, startup, shared links and results stay silent.
    if (
      (name === 'briefing' && prior === 'help') ||
      (name === 'help' && prior !== 'briefing') ||
      ['inputs', 'garage', 'setup', 'record', 'cup', 'atlas', 'fullscreen'].includes(name)
    )
      audio.cue('forward')
    // Help can detour through the guide without losing the paused race underneath.
    if (name !== 'briefing' && prior !== 'briefing') {
      returnToPause =
        (name === 'help' || name === 'fullscreen' || name === 'inputs' || name === 'atlas') &&
        prior === 'pause'
    }
    modal = name
    release()
    if (name !== 'result' || !race.ending) audio.update(race, true, views)
    dialog.dataset.mode = name
    if (name === 'briefing') {
      briefing = showBriefing(dialog, prior === 'help', inputs.active[0], () => closeMenu('done'))
      syncTools()
      return
    }
    dialog.innerHTML =
      name === 'cup'
        ? cupMenu(cups, race.rules)
        : name === 'result' && cup
          ? cupResult(cup, race, cups.saved)
          : renderDialog(name, race, slot, guide)
    if (name === 'pause' || name === 'result') {
      replay.offer(dialog, recording)
      const exit = dialog.querySelector('[data-cmd="grid"]')
      if (exit && returnToCars && !exit.classList.contains('end-trial'))
        exit.textContent = pick('返回选车', 'Back to cars')
    }
    updatePanel =
      name === 'inputs'
        ? inputPanel(el('input-config'), inputs, pads, race.humans === 1, driver, race.tour)
        : undefined
    if (name === 'pause') syncTools()
    if (name === 'setup') {
      bindShare(race.rules.mode)
      bindDaily(race.rules.mode)
    }
    if (!dialog.open) dialog.showModal()
    if (name === 'garage') {
      draft = { ...race.rules.setup[slot] }
      finishes = liveryDraft(local.liveries[slot], slot, race.rules.vehicles[slot])
      syncColors = bindFinish(
        slot,
        () => draft,
        () => preview(false),
        () => modelScheme(el<HTMLFormElement>('garage-options').vehicle.value as Model, slot),
      )
      syncSchemes = bindSchemes(presets, slot, (look, saved) => {
        draft = withLivery(slot, draft, saved ? look : { ...look, raceNumber: draft.raceNumber })
        syncColors()
        preview(false)
      })
      changeSection(tab)
      preview()
    }
    if (name === 'trailer') {
      stopTrailer = playTrailer(!audio.enabled)
      el('film').focus({ preventScroll: true })
      return
    }
    // WebKit can scroll the focused action back into view after a tap.
    // Keep the driving controls visible when the device panel is taller than the screen.
    const primary =
      name === 'help'
        ? '#review-briefing'
        : name === 'inputs' && dialog.scrollHeight > dialog.clientHeight
          ? '[data-driving][aria-pressed="true"]'
          : '.action'
    dialog
      .querySelector<HTMLElement>(
        name === 'garage' && tab !== 'models'
          ? '.garage-tabs [aria-pressed="true"]'
          : name === 'setup' && screen === 'tracks'
            ? 'input[name="weather"]:checked'
            : name === 'setup' || name === 'garage'
              ? 'form input:checked'
              : name === 'atlas'
                ? '[data-driver]'
                : primary,
      )
      ?.focus({ preventScroll: true })
    dialog.scrollTop = 0
  }
  function closeMenu(reason: 'dismiss' | 'navigate' | 'done' = 'dismiss') {
    if (reason !== 'navigate') audio.cue(reason === 'done' ? 'confirm' : 'back')
    if (modal === 'atlas' && dismissPhoto(dialog)) return
    const wasBriefing = briefing
    briefing = undefined
    if (wasBriefing?.review && reason !== 'navigate') return openMenu('help')
    if (returnToPause) {
      openMenu('pause')
      return
    }
    const wasGarage = modal === 'garage'
    if (wasGarage) {
      studio?.release()
      view.cancelPreview()
    }
    if (modal === 'result') {
      prepare('grid')
      return
    }
    const wasTrailer = modal === 'trailer'
    if (modal === 'inputs') pads.release()
    updatePanel = undefined
    stopTrailer?.()
    stopTrailer = undefined
    modal = null
    dialog.close()
    if (wasBriefing && screen !== 'grid') pages.primary().focus({ preventScroll: true })
    else if (wasTrailer) trailer.focus({ preventScroll: true })
    else if (screen === 'grid') canvas.focus({ preventScroll: true })
    if (wasGarage && screen === 'cars') pages.update(screen, race)
    pads.resumeCameras()
    previous = performance.now()
    if (race.phase !== 'grid') {
      audio.unlock()
      frame = requestAnimationFrame(loop)
    }
  }
  function prepare(
    phase: 'grid' | 'countdown',
    circuit: Circuit = race.circuit,
    laps = race.raceLaps,
    rules: Rules = race.rules,
  ) {
    stopFrame()
    if (phase === 'countdown') audio.cue('start')
    const coldStart = phase === 'countdown' && screen === 'cars' && !view.hasCourse(circuit)
    const resetInputs = !!modal || phase === 'grid' || screen !== 'grid'
    if (resetInputs) release()
    modal = null
    returnToPause = false
    dialog.close()
    if (phase === 'countdown' && screen !== 'grid') setScreen('grid')
    if (screen === 'grid') canvas.focus({ preventScroll: true })
    if (phase === 'grid' && regularGrid) {
      ;({ circuit, laps, rules } = regularGrid)
      regularGrid = undefined
      cup = undefined
    }
    show = undefined
    area = undefined
    board.reset()
    race = lineup(circuit, laps, rules)
    if (phase === 'grid' && returnToCars) {
      returnToCars = false
      setScreen('cars')
      pages.primary().focus({ preventScroll: true })
    } else if (screen !== 'grid') pages.update(screen, race)
    race.phase = race.tour && phase === 'countdown' ? 'racing' : phase
    recording = phase === 'countdown' ? raceRecorder(race) : undefined
    if (race.tour) recording?.capture()
    pads.assign()
    if (resetInputs) pads.resumeCameras()
    accumulator = 0
    function firstFrame() {
      intro?.remove()
      intro = undefined
      render()
      previous = performance.now()
      if (phase === 'countdown') frame = requestAnimationFrame(loop)
      else warmCameras()
    }
    if (!coldStart) return firstFrame()
    // Let the browser paint once before compiling the circuit and cockpit.
    // Pause or a new session cancels either frame. The countdown clock
    // starts only after the actual grid has been drawn.
    intro = pages.gridIntro(race)
    hud(race, keys, cup)
    home.hidden = true
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(firstFrame)
    })
  }
  function runRound(reset = false) {
    regularGrid ??= { circuit: race.circuit, laps: race.raceLaps, rules: race.rules }
    const prior = cups.find()
    cup = !reset && prior && !finished(prior) ? prior : enterCup(cups.choice, regularGrid.rules, prior)
    cups.save(cup)
    const { circuit, laps, rules } = stageSetup(cup, regularGrid.rules)
    // A resumed cup may be locked to a different model from today's garage.
    rules.setup = [...rules.setup]
    for (const id of [0, 1] as const) {
      if (rules.vehicles[id] !== regularGrid.rules.vehicles[id])
        rules.setup[id] = forModel(local.liveries[id], id, rules.vehicles[id], rules.setup[id])
    }
    prepare('countdown', circuit, laps, rules)
  }
  function advance() {
    if (!cup) return prepare('countdown')
    if (!finished(cup)) return runRound()
    prepare('grid')
    openMenu('cup')
  }
  function redrawCup(id?: string, confirm = false) {
    const scroll = dialog.scrollTop
    dialog.innerHTML = cupMenu(cups, race.rules, confirm)
    const focus = id ? el(id) : dialog.querySelector<HTMLElement>('.action')
    dialog.scrollTop = scroll
    focus?.focus({ preventScroll: true })
  }
  function settle() {
    if (modal === 'result') return
    if (cup) {
      cup = scoreRound(cup, race)
      cups.save(cup)
    }
    resultStart = performance.now()
    openMenu('result')
    render()
  }
  function skip() {
    if ((modal === 'pause' || (!modal && allDriversIn(race))) && skipFinish(race)) settle()
  }
  function toggle() {
    if (modal === 'pause') closeMenu()
    else if (modal === 'result') advance()
    else if (!modal && race.phase === 'grid') prepare('countdown')
    else if (!modal) {
      audio.cue('tick')
      openMenu('pause')
    }
  }
  function remember(edit: GridEdit) {
    el('save-warning').hidden = writeSettings(edit)
  }
  function configure(rules: Rules, circuit: Circuit, laps: number) {
    visiting = false
    remember({ kind: 'event', grid: { circuit, laps, rules } })
    prepare('grid', circuit, laps, rules)
  }
  function receiveShare() {
    const daily = readDaily(location.hash)
    const shared = daily ?? readShare(location.hash)
    const visit = visitMode(location.hash)
    if (!shared && !visit) return
    if (briefing && race.phase === 'grid' && !cup) closeMenu('navigate')
    // Consume once, so refresh after either choice returns to the saved grid.
    try {
      history.replaceState(history.state, '', location.href.split('#')[0])
    } catch {
      // A restricted file viewer may disallow rewriting the current URL.
    }
    if (modal || cup || replay.active || race.phase !== 'grid') return
    if (screen !== 'grid') changePage('grid', true)
    if (!shared) {
      if (!visiting || race.rules.mode !== visit) {
        const { circuit, laps, rules } = westLakeVisit(race.rules, visit)
        visiting = true
        prepare('grid', circuit, laps, rules)
      }
      return
    }
    openMenu('shared')
    if (daily) el('modal-title').textContent = tr('今日推荐')
    el('shared-info').innerHTML = sharePreview(shared)
    el('apply-race').onclick = () => {
      if (modal !== 'shared') return
      audio.cue('confirm')
      const grid = sharedGrid(race, shared)
      configure(grid.rules, grid.circuit, grid.laps)
    }
  }
  function pauseOnLeave() {
    release()
    replay.active?.pause()
    if (modal === 'result') audio.update(race, true, views)
    if (!modal && (race.phase === 'racing' || race.phase === 'countdown')) openMenu('pause')
  }
  function padCommand(id: Player, command: Command) {
    if (replay.active) return replay.active.pad(command)
    if (!modal && command === 'confirm' && allDriversIn(race)) return skip()
    if (screen !== 'grid' && !modal) {
      if (command === 'menu') return pages.primary().click()
      if (command === 'back') return changePage('tracks')
      if (command === 'devices') return openMenu('inputs', id)
      if (command === 'guide') return toggleGuide()
      return navigate(command)
    }
    if (command === 'menu') {
      if (briefing) {
        document.body.setAttribute('data-pad-nav', '')
        el('brief-next').click()
      } else if (modal === 'setup' || modal === 'garage') dialog.querySelector('form')?.requestSubmit()
      else if (modal === 'inputs' || modal === 'atlas') closeMenu()
      else if (modal === 'cup' || modal === 'shared')
        dialog.querySelector<HTMLButtonElement>('.action')?.click()
      else toggle()
      return
    }
    if (command === 'back') {
      if (modal) closeMenu()
      else if (race.phase === 'grid') changePage('tracks')
      return
    }
    if (command === 'devices') {
      if (modal === 'inputs') closeMenu()
      else if (!modal || modal === 'pause') openMenu('inputs', id)
      return
    }
    if (!modal) {
      if (command === 'camera' || command === 'previous') switchCamera(id, command === 'previous')
      if (command === 'lights') setLights(id, race.cars[id].lights ? 'off' : 'on')
      if (command === 'guide') toggleGuide()
      if (race.phase !== 'grid') return
    }
    if (
      command === 'confirm' ||
      command === 'left' ||
      command === 'right' ||
      command === 'up' ||
      command === 'down'
    )
      navigate(command)
  }
  setup.onclick = () => openMenu('setup')
  el('city-go').onclick = () => {
    if (race.phase !== 'grid' || modal) return
    openMenu('setup')
    showLayouts('city')
    el('layouts').querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true })
  }
  el('cup').onclick = () => openMenu('cup')
  // A portable file never depends on the website or its sibling media.
  trailer.hidden = location.protocol === 'file:'
  trailer.onclick = () => openMenu('trailer')
  el('ai-settings').onclick = () => {
    if (race.trial) return openMenu('record')
    openMenu('setup')
    dialog
      .querySelector<HTMLElement>(
        race.tour ? 'input[name="traffic"]:checked' : 'input[name="opponents"]:checked',
      )
      ?.focus()
  }
  for (const mode of ['solo', 'duel', 'trial'] as const) {
    el(mode).onclick = () => {
      if (race.phase !== 'grid' || mode === race.rules.mode) return
      remember({ kind: 'mode', mode })
      prepare('grid', race.circuit, race.raceLaps, { ...race.rules, mode })
    }
  }
  function switchCamera(id: Player, reverse = false) {
    if (modal || id >= race.humans || race.phase === 'finished' || race.cars[id].finish !== null) return
    const street = race.cars[id].street
    if (street) street.lookout = undefined
    views[id] = nextCamera(views[id], reverse)
    setCamera(id, views[id])
    try {
      localStorage.setItem(`apex.view.${id}`, views[id])
    } catch {
      // Keep the selection for the current session.
    }
    canvas.focus({ preventScroll: true })
    if (race.phase === 'grid') render()
  }
  function setLights(id: Player, mode: Lamps) {
    if (id >= race.humans) return
    const car = race.cars[id]
    car.lamps = mode
    car.lights = lampsOn(mode, race.sky)
    const setup: Rules['setup'] = [...race.rules.setup]
    setup[id] = { ...setup[id], lamps: mode }
    race.rules = { ...race.rules, setup }
    if (!cup) remember({ kind: 'lights', id, lamps: mode })
    if (race.phase === 'grid' || modal) render()
  }
  function setGhost(visible: boolean) {
    if (!race.trial) return
    records.show(visible)
    race.trial.visible = visible
    const option = dialog.querySelector<HTMLInputElement>('input[name=ghost]')
    if (option) option.checked = visible
    if (modal || race.phase === 'grid') render()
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
    setCamera(id, views[id])
    el(`camera-${id}`).onclick = (event) => switchCamera(id, event.shiftKey)
    el(`lamp-${id}`).onclick = () => {
      setLights(id, race.cars[id].lights ? 'off' : 'on')
      canvas.focus({ preventScroll: true })
    }
    el(`garage-${id}`).onclick = () => {
      slot = id
      openMenu('garage')
    }
    const hint = el(`panel-${id}`).querySelector<HTMLButtonElement>('.pad-hint')
    if (hint) hint.onclick = () => openMenu('inputs', id)
  }
  el('inputs').onclick = () => openMenu('inputs')
  el('help').onclick = () => openMenu('help')
  el('pause').onclick = toggle
  function openAtlas() {
    if (race.tour && race.phase === 'racing' && (!modal || modal === 'pause') && !replay.active)
      openMenu('atlas')
  }
  el('map').onclick = openAtlas
  el('start').onclick = toggle
  // Capture only discrete choices. The rail arrows and gamepads activate
  // the same buttons, while driving, dragging and replay stay out of this path.
  document.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest('button')
      if (!button?.closest('#dialog, #selection, .modes')) return
      if (button.id === 'brief-prev') audio.cue('back')
      else if (button.id === 'brief-next' && !button.closest('[data-step="3"]')) audio.cue('forward')
      else if (button.matches('[aria-pressed="false"]')) audio.cue('select')
    },
    true,
  )
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeMenu()
  })
  dialog.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button')
    const cmd = button?.dataset.cmd
    if (modal === 'atlas' && button && cmd !== 'close') {
      if (mapAction(dialog, race, button)) {
        returnToPause = false
        closeMenu()
      }
      return
    }
    if (modal === 'cup' && button) {
      const { series, players } = button.dataset
      if (series || players) {
        cups.choose({
          ...cups.choice,
          id: (series ?? cups.choice.id) as Series,
          mode: (players ?? cups.choice.mode) as CupMode,
        })
        return redrawCup(button.id)
      }
      if (cmd === 'cup-enter' || cmd === 'cup-reset') return runRound(cmd === 'cup-reset')
      if (cmd === 'cup-back' || cmd === 'cup-confirm') return redrawCup(undefined, cmd === 'cup-confirm')
    }
    if (cmd === 'cup-next' || cmd === 'cup-home') return advance()
    if (cmd === 'skip-finish' && modal === 'pause') return skip()
    if (cmd === 'film-drive' && modal === 'trailer') {
      closeMenu('navigate')
      location.replace('#race/1/纽博格林北环/forward/clear/dusk/solo/1/3/adaptive')
      return
    }
    if (cmd === 'atlas') return openAtlas()
    if (cmd === 'close') closeMenu(button?.classList.contains('action') ? 'done' : 'dismiss')
    if (cmd === 'start') prepare('countdown')
    if (cmd === 'end-trial' && modal === 'pause' && race.trial) {
      race.phase = 'finished'
      render()
      openMenu('result')
      return
    }
    if (cmd === 'grid') {
      audio.cue('back')
      prepare('grid')
    }
    if (cmd === 'help') openMenu('help')
    if (cmd === 'briefing' && modal === 'help') openMenu('briefing')
    if (cmd === 'inputs') openMenu('inputs')
    if (cmd === 'f1' || cmd === 'original' || cmd === 'ring' || cmd === 'city') showLayouts(cmd)
    if (button && cmd === 'return-road' && modal === 'pause' && race.tour) {
      returnToRing(race, race.cars[Number(button.dataset.driver)])
      closeMenu()
    }
    if (cmd === 'presets' && modal === 'garage') {
      changeSection(cmd)
      const form = el<HTMLFormElement>('garage-options')
      showPresets(
        presets,
        slot,
        () => ({ vehicle: form.vehicle.value as Model, setup: { ...draft } }),
        (saved) => {
          draft = { ...saved.setup }
          syncColors()
          preview()
        },
      )
      preview(false)
      return
    }
    if (cmd === 'tuning' || cmd === 'models' || cmd === 'appearance') {
      changeSection(cmd)
      preview(false)
      // On wide screens the preview separates the tab from its controls.
      if (cmd === 'tuning' && document.body.hasAttribute('data-pad-nav'))
        dialog
          .querySelector<HTMLInputElement>('#tuning .rubber :checked')
          ?.focus({ preventScroll: true })
    }
    if (cmd === 'reset') {
      draft = { ...factory(), ...readLivery(slot, draft) }
      preview()
    }
  })
  dialog.addEventListener('input', (event) => {
    const target = event.target
    if (modal !== 'garage' || !(target instanceof HTMLInputElement)) return
    switch (target.name) {
      case 'vehicle':
        draft = finishes.switchCar(target.value as Model, draft)
        syncColors()
        break
      case 'global':
        draft = finishes.toggle(draft)
        syncColors()
        break
      case 'tyre':
        draft.tyre = target.value as typeof draft.tyre
        break
      case 'lamps':
        draft.lamps = target.value as Lamps
        break
      case 'abs':
      case 'tcs':
      case 'manual':
        draft[target.name] = target.checked
        break
      case 'maximum':
      case 'minimum':
      case 'lock':
        draft[target.name] = target.valueAsNumber
        break
    }
    preview(['vehicle', 'tyre', 'maximum', 'abs', 'tcs', 'manual'].includes(target.name))
  })
  dialog.addEventListener('change', (event) => {
    const target = event.target
    if (
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLInputElement && ['radio', 'checkbox', 'range'].includes(target.type))
    )
      audio.cue('tick')
    if (modal === 'cup' && target instanceof HTMLSelectElement) {
      cups.choose({ ...cups.choice, difficulty: target.value as Rules['difficulty'] })
      return redrawCup(target.id)
    }
    if (
      (modal === 'pause' || modal === 'record') &&
      target instanceof HTMLSelectElement &&
      target.name === 'ghost-mode' &&
      race.trial
    ) {
      race.trial.bySector = target.value === 'sector'
      records.show(race.trial.visible, race.trial.bySector)
      render()
      return
    }
    if (modal === 'pause' && target instanceof HTMLSelectElement)
      setLights(Number(target.dataset.driver) as Player, target.value as Lamps)
    if (!(target instanceof HTMLInputElement)) return
    if (target.name === 'ghost' && (modal === 'pause' || modal === 'record')) setGhost(target.checked)
    if (modal === 'pause' && target.name === 'guide') {
      setGuide(target.checked)
      drawRace()
    }
    if (modal === 'setup' && target.name === 'weather')
      el('forecast').innerHTML = forecast(target.value as Weather)
    if (modal === 'setup' && target.name === 'opponents') {
      el<HTMLFieldSetElement>('difficulty-field').disabled = target.value === '0'
    }
  })
  dialog.addEventListener('submit', (event) => {
    event.preventDefault()
    audio.cue('confirm')
    const data = new FormData(event.target as HTMLFormElement)
    const rules: Rules = {
      ...race.rules,
      vehicles: [...race.rules.vehicles],
      setup: [...race.rules.setup],
    }
    if (modal === 'garage') {
      const vehicle = data.get('vehicle') as Model
      rules.vehicles[slot] = vehicle
      studio?.release()
      rules.setup[slot] = { ...draft }
      rememberLivery(local.liveries[slot], slot, vehicle, draft, finishes.global)
      remember({ kind: 'garage', id: slot, vehicle, setup: rules.setup[slot], global: finishes.global })
      prepare('grid', race.circuit, race.raceLaps, rules)
    } else if (modal === 'setup') {
      setGuide(data.has('guide'))
      rules.weather = data.get('weather') as Weather
      rules.time = data.get('time') as Rules['time']
      if (rules.mode === 'trial') records.show(data.has('ghost'), data.get('ghost-mode') === 'sector')
      else if (rules.mode === 'solo') {
        rules.opponents = Number(data.get('opponents')) as Rules['opponents']
      } else rules.duelOpponents = Number(data.get('opponents')) as Rules['duelOpponents']
      if (data.has('difficulty')) rules.difficulty = data.get('difficulty') as Rules['difficulty']
      const circuit = circuitFor(Number(data.get('layout')), data.get('direction') === 'reverse')
      if (circuit.series === 'city' && rules.mode !== 'trial')
        rules.city = cityOptions(data.get('city-mode'), data.get('traffic'))
      configure(rules, circuit, data.has('laps') ? Number(data.get('laps')) : race.raceLaps)
    }
  })

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.altKey || event.ctrlKey) return
    if (replay.active) return replay.active.keyboard(event)
    if (briefing) {
      if (event.repeat && ['Enter', 'Space', 'Escape'].includes(event.code)) event.preventDefault()
      return
    }
    if (event.key === 'Enter' && !event.isComposing) {
      // Holding skip must not activate the newly focused rematch or next round.
      if (modal === 'result' && event.repeat) return event.preventDefault()
      if (!modal && allDriversIn(race)) {
        event.preventDefault()
        if (!event.repeat) skip()
        return
      }
    }
    if (!modal && screen !== 'grid' && event.code !== 'KeyI' && event.code !== 'KeyL')
      return pages.keyboard(event)
    if (!event.repeat && !event.isComposing && event.code === 'KeyI' && (!modal || modal === 'pause'))
      openMenu('inputs')
    if (!event.repeat && !event.isComposing && event.code === 'KeyB') {
      if (modal === 'atlas') closeMenu()
      else openAtlas()
    }
    if (
      !modal &&
      race.tour &&
      race.phase === 'racing' &&
      !event.repeat &&
      !event.isComposing &&
      (event.code === 'KeyR' || event.code === 'KeyT')
    ) {
      const car = race.cars[event.code === 'KeyR' ? 0 : 1]
      if (car) returnToRing(race, car)
    }
    if (!event.repeat && !event.isComposing && event.code === 'KeyL') toggleGuide()
    if (
      !event.repeat &&
      !event.isComposing &&
      event.code === 'KeyG' &&
      race.trial &&
      (!modal || modal === 'pause')
    )
      setGhost(!records.visible)
    if (
      !modal &&
      !event.repeat &&
      !event.isComposing &&
      (event.code === 'KeyH' || event.code === 'KeyJ')
    ) {
      const id = event.code === 'KeyH' ? 0 : 1
      if (id < race.humans) setLights(id, race.cars[id].lights ? 'off' : 'on')
    }
    if (!event.repeat && !event.isComposing && (event.code === 'KeyC' || event.code === 'KeyM'))
      switchCamera(event.code === 'KeyC' ? 0 : 1, event.shiftKey)
    if (event.code === 'Escape' && !modal && !event.repeat) {
      event.preventDefault()
      if (race.phase === 'grid') changePage('tracks')
      else toggle()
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
  function reframe() {
    area = undefined
    if (replay.active) replay.active.draw()
    // A resize can be the last frame of the finish shot. Close the audio gate too.
    else if (modal === 'result') render()
    else drawRace()
  }
  new ResizeObserver(() => {
    view.resize()
    if (screen === 'grid' && !intro) reframe()
  }).observe(canvas)
  const resizeBoard = new ResizeObserver(() => {
    if (show && document.body.dataset.finish && !replay.active) reframe()
  })
  resizeBoard.observe(board.card)
  resizeBoard.observe(dialog)

  setScreen(screen)
  render()
  window.addEventListener('hashchange', receiveShare)
  receiveShare()
  if (screen === 'tracks' && !briefingHidden()) openMenu('briefing')
  warmCameras()
  // Static screens don't redraw the 3D scene. Keep the menus usable by
  // controller, and sample just before physics on live racing frames.
  let lastGridFrame = 0
  function menuFrame(now: number) {
    if (modal || race.phase === 'grid') {
      pads.poll(now)
      if (
        screen === 'grid' &&
        !modal &&
        race.phase === 'grid' &&
        (view.glance(keys, (now - lastGridFrame) / 1000) || view.needsRefresh())
      )
        render()
      lastGridFrame = now
      if (modal === 'result' && show && !show.holding) {
        if (replay.active || document.hidden) audio.update(race, true, views)
        else render()
      }
      replay.active?.tick(now)
      updatePanel?.()
      briefing?.pad(pads.slots[0]?.input, pads.slots[1]?.input)
    }
    requestAnimationFrame(menuFrame)
  }
  requestAnimationFrame(menuFrame)
  // The cached livery bakes lettering into a canvas. Wait for its font when
  // warming in the background, never when the user actively chooses a car.
  void lettering.then(() => {
    window.requestIdleCallback?.(() => {
      if (studio || (modal && !briefing) || race.phase !== 'grid' || document.hidden) return
      studio = makeStudio()
      const car = race.cars[0]
      void studio.warm(view.preview(0, car.model, car.kit.tyre, car))
    })
  })
  function loop(now: number) {
    if (modal || race.phase === 'grid') return
    pads.poll(now)
    if (modal) return
    const delta = Math.max(0, (now - previous) / 1000)
    view.glance(keys, delta)
    previous = now
    accumulator += Math.min(delta, 0.25)
    const trial = race.trial
    const revision = trial?.revision
    while (accumulator >= timeStep) {
      stepRace(race, keys)
      recording?.capture()
      keys[0].change = keys[1].change = undefined
      accumulator -= timeStep
    }
    // Save a personal improvement at the gate. Neither a reload nor
    // abandoning an unfinished lap should discard an earlier flying lap.
    if (trial && trial.revision !== revision) {
      records.saveTrial(trialKey(race.circuit, race.rules), trial)
    }
    pads.road(now)
    if (race.phase === 'finished') return settle()
    render()
    frame = requestAnimationFrame(loop)
  }
}

run().catch((error) => {
  console.error(error)
  el('loading').innerHTML =
    `<span>${tr('赛道加载失败，请使用支持 WebGL 2 的浏览器并开启硬件加速。')}</span><button class="secondary" type="button">${tr('重试')}</button>`
  el('loading')
    .querySelector('button')
    ?.addEventListener('click', () => location.reload())
})
