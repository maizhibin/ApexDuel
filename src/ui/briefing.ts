import { buttons, type Reading, type Source } from '../game/gamepad.ts'
import { changeLanguage, pick, tr } from '../i18n.ts'
import { el } from './hud.ts'
import { type Icon, icon } from './icons.ts'
import { changeScene } from './motion.ts'

const preference = 'apex.briefing'
export const briefingTitle = pick('新手引导', 'Quick start')

export function briefingHidden() {
  try {
    return localStorage.getItem(preference) === 'off'
  } catch {
    return false
  }
}

const headings = [
  pick('你的<em>第一圈</em>', 'Your <em>first lap</em>'),
  pick('掌控<em>赛车</em>', 'Take <em>control</em>'),
  pick('看线<em>过弯</em>', 'Read <em>the line</em>'),
]

function startStep() {
  function tip(symbol: Icon, title: string, text: string) {
    return `<li>${icon(symbol)}<div><b>${title}</b><span>${text}</span></div></li>`
  }
  return `<ol class="brief-tips">
    ${tip('duel', pick('选择模式', 'Choose a mode'), pick('单人挑战 AI，或和朋友分屏对决。', 'Race the AI or play split screen.'))}
    ${tip('race', pick('选择赛道', 'Pick a track'), pick('试试弯道平缓的「飞翼高速环道」。', 'Try Skywing Speedway’s gentle turns.'))}
    ${tip('chase', pick('选择赛车', 'Choose a car'), pick('点「开始比赛」，绿灯亮起就加速。', 'Select Start Race and go on green.'))}
  </ol>`
}

const devices = { keyboard: tr('键盘'), pad: tr('手柄'), touch: tr('触控') }
const steer = tr('转向')
const gas = tr('加速')
const brake = tr('刹车')
const camera = tr('视角')

function controlsStep(device: Source) {
  const tabs = Object.entries(devices)
    .map(
      ([name, label]) =>
        `<button type="button" data-device="${name}" aria-pressed="${device === name}">${icon(name as Source)}${label}</button>`,
    )
    .join('')
  return `<div id="brief-devices" role="group" aria-label="${pick('查看操作方式', 'View controls')}">${tabs}</div>
    <div id="brief-bindings">${bindings(device)}</div>`
}

function bindings(device: Source) {
  function key(code: string, label: string) {
    return `<kbd data-code="${code}">${label}</kbd>`
  }
  const rows =
    device === 'keyboard'
      ? [
          [steer, key('KeyA', 'A') + key('KeyD', 'D'), key('ArrowLeft', '←') + key('ArrowRight', '→')],
          [gas, key('KeyW', 'W'), key('ArrowUp', '↑')],
          [brake, key('KeyS', 'S'), key('ArrowDown', '↓')],
          [camera, key('KeyC', 'C'), key('KeyM', 'M')],
        ]
      : device === 'pad'
        ? [
            [steer, key('stick', pick('左摇杆', 'Left stick'))],
            [gas, key('gas', 'RT')],
            [brake, key('brake', 'LT')],
            [camera, key('camera', 'Y') + key('previous', 'LB')],
          ]
        : [
            [steer, pick('左手轻推摇杆', 'Move the left stick')],
            [gas, pick('右手按住油门', 'Hold the gas on the right')],
            [brake, pick('从油门滑到刹车', 'Slide from gas to brake')],
            [camera, pick('点视角按钮', 'Tap the camera button')],
          ]
  const hint =
    device === 'keyboard'
      ? pick('单人任选一组驾驶，按 C 切换视角。', 'Solo uses either set to drive and C for the camera.')
      : device === 'pad'
        ? pick('轻扣扳机微调力度，按菜单键暂停。', 'Squeeze gently for control. Menu pauses.')
        : pick('转向时，右手还可以加速或刹车。', 'Steer and brake at the same time.')
  return `<table>
    ${device === 'keyboard' ? '<thead><tr><td></td><th>P1</th><th>P2</th></tr></thead>' : ''}
    <tbody>${rows.map(([label, ...keys]) => `<tr><th scope="row">${label}</th>${keys.map((k) => `<td>${k}</td>`).join('')}</tr>`).join('')}</tbody>
  </table><div class="brief-hint">${hint}</div>`
}

// The three stills are the same corner, car and weather in the game.
// The speeds illustrate this turn only. The real line uses each car's pace.
const examples = [
  ['green', 120, pick('绿色', 'Green'), pick('保持车速', 'Hold speed')],
  ['yellow', 150, pick('黄色', 'Yellow'), pick('松开油门', 'Lift off')],
  ['red', 180, pick('红色', 'Red'), pick('入弯前刹车', 'Brake before turning')],
] as const

function lineStep(device: Source, example: string) {
  const toggle =
    device === 'touch'
      ? pick('在暂停菜单里开关引导线。', 'Toggle the racing line in Pause.')
      : device === 'pad'
        ? pick('按 RB 开关引导线。', 'Press RB to toggle the racing line.')
        : pick('按 L 开关引导线。', 'Press L to toggle the racing line.')
  return `<div class="brief-demo">${pick('选个车速，看同一个弯的箭头怎么变。', 'Try different speeds at the same bend.')}</div>
    <div id="brief-speeds" role="group" aria-label="${pick('入弯示例', 'Cornering examples')}">
      ${examples
        .map(
          ([
            color,
            speed,
            label,
            action,
          ]) => `<button type="button" data-line="${color}" aria-pressed="${color === example}">
        <i aria-hidden="true"></i><span>${label}</span><b>${action}</b><strong>${speed} <small>km/h</small></strong>
      </button>`,
        )
        .join('')}
    </div>
    <div class="brief-hint">${icon('guide')}${toggle}</div>`
}

export function showBriefing(
  dialog: HTMLDialogElement,
  review: boolean,
  input: Source,
  close: () => void,
) {
  const skip = review ? pick('返回说明', 'Back to help') : pick('跳过引导', 'Skip guide')
  const finish = review ? pick('完成', 'Done') : pick('去选赛道', 'Choose track')
  const language = el('language')
  dialog.innerHTML = `<div id="briefing">
    <div id="brief-art" class="brief-art" aria-hidden="true"></div>
    <div class="brief-top">
      <div class="brand"><img src="${document.querySelector<HTMLImageElement>('.brand img')?.src}" alt="">APEX<span>DUEL</span></div>
      <button type="button" id="brief-sound"></button>
      ${review ? '' : `<button type="button" id="brief-language" lang="${language.lang}" aria-label="${language.title}">${language.textContent}</button>`}
      <button type="button" id="brief-skip" data-cmd="close">${skip}${icon('close')}</button>
    </div>
    <section class="brief-copy">
      <div class="brief-index"><b id="modal-title">${briefingTitle}</b><span id="brief-count"></span><i></i><i></i><i></i></div>
      <h2 id="brief-heading" aria-live="polite" aria-atomic="true"></h2>
      <div id="brief-step"></div>
    </section>
    <div class="brief-bottom">
      <div class="brief-pref">
        <label><input type="checkbox" id="brief-opt" aria-describedby="brief-note" ${briefingHidden() ? 'checked' : ''}><span>${pick('下次不再显示', 'Don’t show on startup')}</span></label>
        <small id="brief-note" role="status">${pick('可在「操作说明」里重新打开', 'Reopen from How to play')}</small>
      </div>
      <button type="button" id="brief-prev">${icon('left')}${pick('上一步', 'Back')}</button>
      <button type="button" class="action selection-cta" id="brief-next" autofocus></button>
    </div>
  </div>`
  const root = el('briefing')
  const art = el('brief-art')
  const next = el('brief-next')
  const previous = el('brief-prev')
  const opt = el<HTMLInputElement>('brief-opt')
  let index = 0
  let device: Source | undefined
  let example = 'red'
  let controlKeys: HTMLElement[] = []

  function show(step: number) {
    const back = step < index
    root.toggleAttribute('data-back', back)
    index = step
    changeScene(
      art,
      step === 0 ? 'welcome' : step === 1 ? 'cockpit' : example,
      back ? 'back' : 'forward',
    )
    if (index === 1) device ??= document.body.hasAttribute('data-pad-nav') ? 'pad' : input
    root.dataset.step = String(index + 1)
    root.dataset.example = example
    el('brief-count').textContent = `0${index + 1} / 03`
    el('brief-heading').innerHTML = `<span>${headings[index]}</span>`
    el('brief-step').innerHTML =
      index === 0
        ? startStep()
        : index === 1
          ? controlsStep(device ?? input)
          : lineStep(device ?? input, example)
    controlKeys = [...root.querySelectorAll<HTMLElement>('#brief-bindings kbd')]
    next.innerHTML = (index === 2 ? finish : pick('下一步', 'Next')) + icon('right')
    previous.hidden = index === 0
    dialog.scrollTop = 0
    if (!dialog.open) dialog.showModal()
    next.focus({ preventScroll: true })
  }
  opt.onchange = () => {
    try {
      if (opt.checked) localStorage.setItem(preference, 'off')
      else localStorage.removeItem(preference)
    } catch {
      opt.checked = !opt.checked
      el('brief-note').textContent = pick('浏览器无法保存此选项', 'This browser can’t save this choice')
    }
  }
  if (!review) el('brief-language').onclick = () => changeLanguage()
  next.onclick = () => (index === 2 ? close() : show(index + 1))
  previous.onclick = () => show(index - 1)
  el('brief-step').onclick = (event) => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    if (button.dataset.device) {
      device = button.dataset.device as Source
      el('brief-bindings').innerHTML = bindings(device)
      controlKeys = [...root.querySelectorAll<HTMLElement>('#brief-bindings kbd')]
    }
    if (button.dataset.line) {
      example = button.dataset.line
      root.dataset.example = example
      changeScene(art, example)
    }
    for (const item of root.querySelectorAll('#brief-step button'))
      item.setAttribute('aria-pressed', String(item === button))
  }
  function key(event: KeyboardEvent) {
    if (
      index !== 1 ||
      device !== 'keyboard' ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.isComposing
    )
      return
    for (const key of controlKeys) {
      if (key.dataset.code === event.code) {
        event.preventDefault()
        key.classList.toggle('held', event.type === 'keydown')
      }
    }
  }
  root.onkeydown = key
  root.onkeyup = key
  root.addEventListener('focusout', () => {
    for (const k of root.querySelectorAll('kbd.held')) k.classList.remove('held')
  })
  function pad(first?: Reading, second?: Reading) {
    if (index !== 1 || device !== 'pad') return
    const held = (first?.held ?? 0) | (second?.held ?? 0)
    for (const key of controlKeys) {
      const code = key.dataset.code
      const active =
        code === 'stick'
          ? Math.max(Math.abs(first?.axis ?? 0), Math.abs(second?.axis ?? 0)) > 0.03
          : code === 'gas' || code === 'brake'
            ? Math.max(first?.[code] ?? 0, second?.[code] ?? 0) > 0.03
            : !!(held & (1 << (code === 'camera' ? buttons.camera : buttons.previous)))
      key.classList.toggle('held', active)
    }
  }
  show(0)
  return { review, pad }
}
