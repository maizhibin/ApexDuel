import {
  type Adjustment,
  adjustments,
  type DeviceMode,
  type Preferences,
  steps,
} from '../game/gamepad.ts'
import type { Player } from '../game/race.ts'
import { pick, tr } from '../i18n.ts'
import type { Inputs } from './controls.ts'
import type { Pads } from './gamepads.ts'
import { keySet } from './hud.ts'
import { icon } from './icons.ts'
import { animatePad, padDrawing } from './pad-drawing.ts'

const sources = { auto: tr('自动切换'), pad: tr('手柄'), keyboard: tr('键盘'), touch: tr('触控') }
const modes = Object.keys(sources) as DeviceMode[]
const options = Object.keys(adjustments) as Adjustment[]

function drivingSettings({ driving, stability }: Preferences, tour: boolean) {
  const description = tour
    ? pick('自由巡游可驶入支路，赛道回正辅助暂时停用。', 'Steering assist is off in Free drive.')
    : driving === 'arcade'
      ? pick('松开方向，短暂辅助车头对齐赛道。', 'Briefly helps align the car on release.')
      : pick('松开方向只回正前轮，出弯需自己修正。', 'Only the front wheels center on release.')
  return `<section class="drive-settings">
    <div class="drive-mode">
      <strong id="drive-label">${pick('驾驶模式', 'Driving mode')}</strong>
      <div role="group" aria-labelledby="drive-label" aria-describedby="drive-hint">
        <button type="button" id="drive-arcade" data-driving="arcade" aria-pressed="${driving === 'arcade'}">${pick('娱乐', 'Arcade')}</button>
        <button type="button" id="drive-simulation" data-driving="simulation" aria-pressed="${driving === 'simulation'}">${pick('拟真', 'Simulation')}</button>
      </div>
      <small id="drive-hint" role="status">${description}</small>
    </div>
    <div class="adjustment camera-level">
      <label for="adjust-stability">${pick('镜头稳定度', 'Camera stability')}</label>
      <output for="adjust-stability">${stability}%</output>
      <input type="range" id="adjust-stability" data-adjust="stability" min="0" max="100" value="${stability}" aria-describedby="stability-hint">
      <small id="stability-hint"><span>${pick('紧随车头', 'Follow car')}</span><span>${pick('减少晃动', 'Steadier view')}</span></small>
    </div>
  </section>`
}

function hint(mode: DeviceMode, id: Player, solo: boolean) {
  if (mode === 'auto') return tr('使用摇杆、踏板或方向键即可切换，另一位车手不受影响。')
  if (mode === 'pad') return tr('每只手柄只控制一辆车。选择另一位车手的手柄可交换分配。')
  const second = id === 1
  return mode === 'keyboard'
    ? `${solo ? pick('单人可用 WASD 或方向键。', 'Use WASD or arrow keys. ') : second ? pick('方向键控制 P2。', 'P2 uses arrow keys. ') : pick('WASD 控制 P1。', 'P1 uses WASD. ')}${second ? 'M' : 'C'} ${pick('切视角，', 'changes the camera, ')}${second ? 'J' : 'H'} ${pick('开关头灯，', 'switches lights, ')}${second ? 'N' : 'V'} ${pick('按住后视。', 'holds rear view.')}`
    : tr('在画面左侧推动摇杆转向，右手可在油门和刹车之间滑动。')
}

function tips(mode: DeviceMode, id: Player) {
  return mode === 'keyboard'
    ? `<div class="manual-device p${id + 1}">
      ${keySet(id, false)}
      <div><strong>${id ? tr('方向键') : 'W A S D'}</strong>
      <small>${id ? tr('↑ 加速　↓ 刹车或倒车　← → 转向') : tr('W 加速　S 刹车或倒车　A D 转向')}</small>
      <small>${tr('空格开始或暂停　L 引导线　I 操控设置')}</small><small>${id ? 'N' : 'V'}　${tr('按住后视')}</small></div>
    </div>`
    : `<div class="manual-device">
      <div class="example-stick">${icon('wheel')}</div>
      <div><strong>${tr('虚拟摇杆')}</strong><small>${tr('轻推微调，推到边缘打满方向')}</small><small>${tr('按住刹车，停车后倒车')}</small><small>${tr('按住后视按钮查看后方')}</small></div>
      <div class="example-pedals"><b>${tr('刹车')}</b><b>${tr('油门')}</b></div>
    </div>`
}

export function inputPanel(
  root: HTMLElement,
  inputs: Inputs,
  pads: Pads,
  solo: boolean,
  id: Player,
  tour: boolean,
) {
  const get = (selector: string) => root.querySelector(selector) as HTMLElement
  let revision = -1
  let animate: ReturnType<typeof animatePad> | undefined
  function draw() {
    revision = pads.revision
    animate = undefined
    const pref = inputs.prefs[id]
    const pad = pads.slots[id]
    const wizard = pads.wizard
    const mode = pref.mode
    const connected = pad?.layout
    const available = pad?.motor.available
    const hasPads = pads.devices.size > 0
    const adjusting = mode === 'auto' || mode === 'pad'
    const tabs = ([0, 1] as const)
      .slice(0, solo ? 1 : 2)
      .map((p) => {
        const bound = pads.slots[p]
        const name =
          bound && inputs.active[p] === 'pad'
            ? `${tr('手柄')} ${bound.raw.index + 1}`
            : sources[inputs.active[p]]
        return `<button type="button" id="seat-${p}" class="p${p + 1}" data-seat="${p}" aria-pressed="${p === id}"><b>P${p + 1}</b>${name}</button>`
      })
      .join('')
    const auto = !pads.supported
      ? tr('浏览器未开放手柄接口。请通过 HTTPS 打开游戏，或改用键盘和触控。')
      : pad && !connected
        ? tr('此手柄未提供标准布局。先松开所有按键和摇杆，再点「校准」。')
        : !pad && hasPads
          ? tr('没有空闲手柄。选择已连接的手柄可交给当前车手。')
          : !pad
            ? tr('连接蓝牙手柄或插入 2.4G 接收器，按任意手柄键唤醒。')
            : mode === 'auto' && solo
              ? tr('用左摇杆、扳机或键盘即可切换。触屏设备轻触赛道切回触控。')
              : hint(mode, id, solo)
    const controls = options
      .map((key) => {
        const { label, min, max } = adjustments[key]
        return `<div class="adjustment">
        <label for="adjust-${key}">${label}</label><output for="adjust-${key}">${pref[key]}%</output>
        <input type="range" id="adjust-${key}" data-adjust="${key}" min="${min}" max="${max}" value="${pref[key]}">
      </div>`
      })
      .join('')
    const raw = pad && pad.raw.mapping !== 'standard'
    const header = `<div class="seat-toggle" role="group" aria-label="${tr('设置车手')}">${tabs}</div>
      ${drivingSettings(pref, tour)}
      <div class="source-toggle" role="group" aria-label="${tr('输入方式')}">
      ${modes.map((m) => `<button type="button" id="source-${m}" data-source="${m}" aria-pressed="${m === mode}">${icon(m === 'auto' ? 'swap' : m)}${sources[m]}</button>`).join('')}
      </div>
      <div class="input-note" role="status">${adjusting ? auto : hint(mode, id, solo)}</div>`
    const panel = `<div class="pad-workbench">
      <section class="instrument" aria-label="${tr('手柄输入预览')}">
        <div class="device-name">
          <span class="led ${connected ? 'online' : ''}"></span>
          ${hasPads ? `<select id="pad-device" aria-label="${tr('分配手柄')}"></select>` : `<strong>${pads.supported ? tr('等待手柄连接') : tr('无法读取手柄')}</strong>`}
          ${raw ? `<button type="button" id="calibrate">${tr('校准')}</button>` : `<small>${tr('标准布局')}</small>`}
        </div>
        ${padDrawing()}
        <div class="button-guide">
          ${raw ? `<span>${tr('自定义映射')}</span><span>${tr('左摇杆转向')}</span><span>${tr('刹车优先')}</span>` : `<span class="camera-key"><b>Y / LB</b>${tr('视角')}</span><span class="rear-key"><b>R3</b>${pick('按住后视', 'Rear view')}</span><span class="look-key"><b>RS</b>${pick('环视', 'Look')}</span><span class="lights-key"><b>X</b>${tr('头灯')}</span><span class="line-key"><b>RB</b>${tr('引导线')}</span><span class="menu-key"><b>☰</b>${pick('开始 / 暂停', 'Start/Pause')}</span>`}
        </div>
      </section>
      <section class="adjustments" aria-label="${tr('手感调校')}">
        <div class="adjust-title"><strong>${tr('手感调校')}</strong><button id="pad-reset" type="button">${tr('恢复默认')}</button></div>
        ${controls}
        <button id="pad-test" type="button" ${!available || !pref.vibration ? 'disabled' : ''}>${pad && !available ? tr('当前设备无振动接口') : tr('测试振动')}</button>
      </section>
    </div>`
    const focus = root.contains(document.activeElement) ? document.activeElement?.id : ''
    root.innerHTML = wizard
      ? `<section class="calibrate">
      <span id="step-count"></span><strong id="instruction" role="status"></strong>
      <small>${tr('先绑定方向、油门和刹车，右摇杆和其他按键可跳过。')}</small>
      <footer><button type="button" id="pad-cancel" class="secondary">${tr('取消校准')}</button>
      <button type="button" id="pad-skip" class="secondary" disabled>${tr('跳过此键')}</button></footer></section>`
      : `${header}${adjusting ? panel : tips(mode, id)}
      <footer><small>${adjusting ? tr('十字键选择　A 确认　B 返回') : tr('设置自动保存，仅影响当前车手')}</small>
        <button type="button" class="action" data-cmd="close" id="inputs-done">${icon('check')}<span>${tr('完成')}</span></button>
      </footer>`
    if (!wizard) level(get('#adjust-stability') as HTMLInputElement)
    if (!wizard && adjusting) {
      const select = get('#pad-device') as HTMLSelectElement | null
      if (select) {
        if (!pad) select.add(new Option(tr('选择手柄'), '', true, true))
        for (const device of pads.devices.values()) {
          const { index, id: model } = device.raw
          const other = pads.slots.indexOf(device)
          const player = other >= 0 && other !== id ? ` · P${other + 1}` : ''
          const name = model.split(' (')[0].slice(0, 42) || tr('游戏手柄')
          select.add(new Option(`${index + 1}${player}　${name}`, String(index), false, device === pad))
        }
      }
      animate = animatePad(root)
      for (const key of options) level(get(`#adjust-${key}`) as HTMLInputElement)
    }
    const target = focus && document.getElementById(focus)
    if (target) target.focus({ preventScroll: true })
    else if (wizard) get('#pad-cancel').focus()
  }
  function level(slider: HTMLInputElement) {
    const value = slider.valueAsNumber
    const output = slider.previousElementSibling
    if (output) output.textContent = `${value}%`
    slider.style.setProperty('--level', `${(value * 100) / Number(slider.max)}%`)
    slider.setAttribute('aria-valuetext', `${value}%`)
  }
  root.addEventListener('click', async (e) => {
    const button = (e.target as Element).closest('button')
    if (!button) return
    const { seat, source, driving } = button.dataset
    if (seat !== undefined) id = Number(seat) as Player
    else if (driving === 'arcade' || driving === 'simulation') {
      inputs.prefs[id].driving = driving
      inputs.save(id)
    } else if (source) pads.setMode(id, source as DeviceMode)
    else if (button.id === 'calibrate') pads.configure(id)
    else if (button.id === 'pad-cancel') pads.cancel()
    else if (button.id === 'pad-skip') return pads.wizard?.skip()
    else if (button.id === 'pad-reset') {
      for (const k of options) inputs.prefs[id][k] = adjustments[k].initial
      inputs.save(id)
    } else if (button.id === 'pad-test') {
      const ok = await pads.slots[id]?.motor.test(inputs.prefs[id].vibration)
      button.textContent = ok ? tr('测试完成') : tr('设备未响应')
      setTimeout(() => {
        button.textContent = tr('测试振动')
      }, 1400)
      return
    } else return
    draw()
  })
  root.addEventListener('change', (e) => {
    const target = e.target
    if (target instanceof HTMLSelectElement && target.value !== '') {
      pads.setMode(id, inputs.prefs[id].mode, Number(target.value))
      draw()
    }
  })
  root.addEventListener('input', (e) => {
    const slider = e.target
    if (!(slider instanceof HTMLInputElement)) return
    const key = slider.dataset.adjust as Adjustment | 'stability'
    inputs.prefs[id][key] = slider.valueAsNumber
    inputs.save(id)
    level(slider)
    if (key === 'vibration') {
      const pad = pads.slots[id]
      ;(get('#pad-test') as HTMLButtonElement).disabled = !pad?.motor.available || !slider.valueAsNumber
      if (!slider.valueAsNumber) pad?.motor.stop()
    }
  })
  draw()
  return () => {
    if (revision !== pads.revision) draw()
    if (pads.wizard) {
      const { step, instruction, optional } = pads.wizard.status()
      const status = get('#instruction')
      if (status.textContent !== instruction) {
        status.textContent = instruction
        get('#step-count').textContent =
          `${tr('手柄校准')}　${Math.min(step + 1, steps.length)} / ${steps.length}`
        ;(get('#pad-skip') as HTMLButtonElement).disabled = !optional
      }
    } else animate?.(pads.slots[id]?.input)
  }
}
