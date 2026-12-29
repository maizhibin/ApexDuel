import { clamp } from '../game/circuit.ts'
import type { measureSetup } from '../game/garage.ts'
import { driverName, formatTime, grace, type Player, type Race, standings } from '../game/race.ts'
import { lampNames, type TimeOfDay, timeNames, type Weather, weatherNames } from '../game/setup.ts'
import {
  difficulties,
  editions,
  garage,
  marques,
  teams,
  type Vehicle,
  vehicles,
} from '../game/vehicles.ts'
import { english, lapCount, pick, tr, trackText } from '../i18n.ts'
import { finishPanel, schemeBar } from './appearance.ts'
import { briefingTitle } from './briefing.ts'
import { cityChoices, mapTitle, tourMap, tourTitle } from './city.ts'
import { finishStatus, resultGap } from './finish-board.ts'
import { keySet, mapPath } from './hud.ts'
import { icon } from './icons.ts'
import { directionPanel, layoutPanel } from './layouts.ts'
import { shareButton } from './share.ts'
import { spotterOption } from './spotter.ts'
import { trailerPanel } from './trailer.ts'
import { ghostOption, trialPanel, trialSetup } from './trial-panel.ts'
import { forecast, tuningPanel } from './tuning.ts'

export type Modal =
  | 'help'
  | 'setup'
  | 'pause'
  | 'result'
  | 'garage'
  | 'fullscreen'
  | 'trailer'
  | 'inputs'
  | 'record'
  | 'shared'
  | 'atlas'
const closeBtn = `<button type="button" data-cmd="close" class="close" aria-label="${pick('关闭', 'Close')}">${icon('close')}</button>`
const menuBtn = `<button class="secondary" type="button" data-cmd="grid">${tr('返回发车区')}</button>`
const title = (label: string) => `<h2 id="modal-title">${label}</h2>`

function guideSetting(enabled: boolean) {
  return `<div class="guide-setting">
    <label for="guide-option">${tr('最佳路线引导线')}</label>
    <div class="guide-key" id="guide-key"><span>${tr('正常')}</span><span>${tr('收油')}</span><span>${tr('刹车')}</span></div>
    <input type="checkbox" role="switch" id="guide-option" name="guide" aria-describedby="guide-key" ${enabled ? 'checked' : ''}>
  </div>`
}

function settings(race: Race, enabled: boolean) {
  const { rules, circuit, laps } = race
  const solo = rules.mode === 'solo'
  const opponents = solo ? rules.opponents : rules.duelOpponents
  const symbol = (name: string, value: string) => {
    if (name === 'weather') return icon(value as Weather)
    if (name !== 'time') return ''
    const time = value as TimeOfDay
    return icon(time === 'day' ? 'clear' : time)
  }
  const field = (
    name: 'laps' | 'opponents' | 'difficulty' | 'time' | 'weather',
    label: string,
    options: Record<string, string>,
    selected: string | number,
  ) =>
    `<fieldset id="${name}-field" ${name === 'difficulty' && !opponents ? 'disabled' : ''}><legend>${label}</legend><div class="choices ${name}">${Object.entries(
      options,
    )
      .map(
        ([value, text]) =>
          `<label><input type="radio" name="${name}" value="${value}" ${value === String(selected) ? 'checked' : ''}>${symbol(name, value)}${text}</label>`,
      )
      .join('')}</div></fieldset>`
  return `${closeBtn}<div class="settings-heading">${title(tr('比赛设置'))}${directionPanel(circuit)}
      <button type="button" id="daily" aria-label="${tr('填入今日推荐')}" title="${tr('填入当前模式的今日推荐，确认设置后保存')}">
        ${icon('calendar')}<span>${pick('<b>今日</b>推荐', 'Daily<b> Pick</b>')}</span>
      </button>
    </div>
    <form id="options">
      ${layoutPanel(circuit)}
      <output id="active-route">${trackText(circuit.name)}</output>
      <div class="race-fields">
      ${cityChoices(race)}
      ${
        race.trial
          ? trialSetup(race.trial)
          : `
      ${field('laps', tr('比赛圈数'), { 1: tr('1 圈'), 3: tr('3 圈'), 5: tr('5 圈') }, laps)}
      ${field('opponents', tr('AI 对手'), solo ? { 1: tr('1 名'), 3: tr('3 名'), 5: tr('5 名') } : { 0: tr('关闭'), 2: tr('2 名'), 4: tr('4 名') }, opponents)}
      ${field('difficulty', `${tr('AI 难度')}<small>${tr('按分段配速')}</small>`, difficulties, rules.difficulty)}
      <p class="difficulty-note">${tr('自适应看分段用时，忽略名次和车距。其余三档固定。')}</p>`
      }
      </div>
      <div class="conditions">
      ${field('weather', tr('天气'), weatherNames, rules.weather)}
      ${field('time', tr('时段'), timeNames, rules.time)}
      <div id="forecast" aria-live="polite">${forecast(rules.weather)}</div>
      </div>
      ${guideSetting(enabled)}
      <footer>${shareButton()}<button type="submit" class="action">${icon('check')}<span>${tr('确认设置')}</span></button></footer>
    </form>`
}

function garageMenu(race: Race, slot: Player) {
  const selected = race.cars[slot].model
  return `${closeBtn}
    <div class="garage-title p${slot + 1}"><strong>P${slot + 1}</strong>${title(tr('车库'))}
      <div class="garage-tabs">
        <button type="button" data-cmd="models" aria-controls="models">${icon('chase')}${tr('选车')} <b>${garage.length}</b></button>
        <button id="paint" type="button" data-cmd="appearance" aria-controls="appearance">${icon('paint')}${tr('涂装')}</button>
        <button id="tune" type="button" data-cmd="tuning" aria-controls="tuning">${icon('tune')}<span><b>${pick('轮胎与', 'Tires & ')}</b>${tr('调校')}</span></button>
        <button id="presets-tab" type="button" data-cmd="presets" aria-controls="presets">${icon('presets')}${tr('方案')}</button>
      </div>
    </div>
    <form id="garage-options">
      <div class="workshop">
        <fieldset id="models" class="models" aria-label="${tr('车型')}">
          ${garage
            .map(
              (model) => `<label>
            <input type="radio" name="vehicle" value="${model}" ${model === selected ? 'checked' : ''} aria-label="${vehicles[model].name}">
            <strong>${marques[model]}</strong><small>${editions[model]}</small>
            ${icon('check')}
          </label>`,
            )
            .join('')}
        </fieldset>
        ${finishPanel()}
        ${tuningPanel(race.rules.weather)}
        <section id="presets" aria-label="P${slot + 1} ${pick('存车方案', 'presets')}" hidden>
          <div class="preset-list" id="preset-list"></div>
          <div class="preset-message" id="preset-message" role="status"></div>
        </section>
        <div class="exhibition">
          <div id="vehicle-info" aria-live="polite"></div>
          <div id="studio"></div>
          ${schemeBar(slot)}
          <div class="drag-hint">${icon('rotate')} ${tr('拖动旋转')}</div>
        </div>
      </div>
      <footer><div id="performance"></div><button class="action" type="submit">${icon('check')}<span>${tr('确认选车')}</span></button></footer>
    </form>`
}

export function vehicleInfo(spec: Vehicle, result: ReturnType<typeof measureSetup>) {
  const { target, seconds, metres, lateralG } = result
  const stats: [string, string, number, string][] = [
    [tr('极速'), `${Math.round(spec.top * 3.6)} km/h`, spec.top / 100, tr('最高车速')],
    [
      `0–${target}`,
      Number.isFinite(seconds) ? `${seconds.toFixed(2)} ${tr('秒')}` : tr('未达速'),
      target / 50 / seconds,
      `${pick('起步至', 'Time to')} ${target} ${pick('km/h 的时间', 'km/h')}`,
    ],
    [
      tr('过弯'),
      `${lateralG.toFixed(2)} g`,
      lateralG / 2.65,
      `${target} ${pick('km/h 时的理论横向抓地力', 'km/h lateral grip')}`,
    ],
    [
      `${target}–0`,
      Number.isFinite(metres) ? `${metres.toFixed(1)} ${tr('米')}` : tr('未刹停'),
      (16 * (target / 100) ** 2) / metres,
      `${pick('从', 'Stopping distance from')} ${target} ${pick('km/h 刹停的距离', 'km/h')}`,
    ],
  ]
  const info = `<h3>${spec.name}</h3><p>${spec.engine}<i></i>${spec.character}</p>`
  // Retain each meter between cars and while dragging a tuning slider.
  // Only the fill transitions. The measurement is always current.
  function bars(host: HTMLElement) {
    if (!host.childElementCount)
      host.innerHTML = '<div><span></span><i><b></b></i><strong></strong></div>'.repeat(stats.length)
    stats.forEach(([label, reading, value, title], index) => {
      const row = host.children[index] as HTMLElement
      row.title = title
      row.children[0].textContent = label
      row.children[2].textContent = reading
      row
        .querySelector('b')
        ?.style.setProperty('--offset', `${(clamp(value * 100, 0, 100) - 100).toFixed(1)}%`)
    })
  }
  return { info, bars }
}

function guide(race: Race) {
  const solo = race.humans === 1
  const touch = document.body.hasAttribute('data-touch')
  const driving = touch
    ? `<p><b>${tr('左手转向')}</b>　${tr('左右推摇杆，轻推微调，推到边缘打满方向。')}</p>
       <p><b>${tr('右手控速')}</b>　${tr('按住油门加速，直接滑到刹车就能边转弯边减速。停车后继续按住刹车可倒车。')}</p>`
    : `<div class="help-players">
    <div class="p1"><strong>P1</strong>${keySet(0, false)}</div>
    <div class="${solo ? 'p1' : 'p2'}"><strong>${solo ? tr('或') : 'P2'}</strong>${keySet(1, false)}</div>
   </div>
   <p>${solo ? pick('单人可任选一组按键。', 'In solo play, use either set of keys. ') : ''}${tr('按住 W 或 ↑ 加速，用 A / D 或 ← / → 转向。按 S 或 ↓ 刹车，停车后继续按住可倒车。')}</p>`
  return `${closeBtn}${title(tr('操作说明'))}
   <button id="review-briefing" type="button" data-cmd="briefing">${icon('race')}${briefingTitle}${icon('right')}</button>
   ${driving}
   ${race.tour ? `<p><b>${tourTitle}</b>　${pick('在路口转入支路，或沿西湖继续开。点击小地图或按键盘 B，选择景点和车辆。按 R（P1）或 T（P2）返回附近环线，也可在暂停菜单操作。', 'Turn down side streets or follow the lake. Tap the map or press B on the keyboard to pick a car and a scenic stop. Press R (P1) or T (P2) to rejoin the loop nearby, or use the pause menu.')}</p>` : ''}
   ${spotterOption()}
   <p><b>${tr('操控设置')}</b>　${tr('娱乐模式下松开方向，车头会逐渐对齐赛道。拟真模式只回正前轮。倒车和自由巡游时均可自由转向。')}</p>
   <p>${tr('提高镜头稳定度可以减轻左右转向时的画面晃动。两位车手可以分别设置。')}</p>
   <p>${tr('可以在赛道上掉头或逆行。护栏仍会阻挡车辆，逆行穿过终点线不会开启新圈。')}</p>
   <p><b>${tr('手柄')}</b>　${tr('连好蓝牙或 2.4G 接收器后，按任意键唤醒。左摇杆转向，RT 加速，LT 刹车，停车后深按片刻倒车。Y 切视角，X 开关头灯，RB 开关引导线，菜单键开始或暂停。')}</p>
   <p>${tr('右摇杆左右环视、上下调整俯仰。按住 R3 后视，松开恢复原视角。Y / LB 仍可切换视角。')}</p>
   <p>${touch ? tr('按住后视按钮查看后方，松开恢复视角。') : solo ? tr('按住 V 查看后方，松开恢复视角。') : tr('P1 按住 V、P2 按住 N 查看后方，松开恢复视角。')}</p>
   <p>${tr('十字键选菜单，A 确认，B 返回。点「操控」或按手柄的视图键分配设备，双人可以混用手柄、键盘和触控。')}</p>
   <p><b>${tr('手动挡')}</b>　${tr('在车库调校中开启。升挡 / 降挡用 P1 的 E / Q、P2 的 P / O、手柄 A / B 或触屏 ＋ / −。每次只换一挡，停车自动回到一挡。降挡保护亮起时先减速。')}</p>
   <p>${touch ? tr('点视角按钮') : `${tr('点视角按钮或按')} ${solo ? 'C' : tr('C（P1）或 M（P2）')}`}${pick('，依次切换跟车、车内、前车窗和前保险杠视角。', ' to cycle through chase, cockpit, windshield and bumper views. ')}${touch ? '' : pick('按住 Shift 可反向切换。', 'Hold Shift to cycle backward.')}</p>
   <p>${touch ? pick('点顶部暂停键，在暂停菜单里开关最佳路线引导线。', 'Pause to switch the racing line on or off. ') : pick('按 L 或点顶部「引导线」开关最佳路线。', 'Press L or click Line to toggle the racing line. ')}${tr('看车前的箭头，绿色表示速度合适，黄色提示收油，红色提示刹车。双人分屏按各自车速变色。')}</p>
   <p>${tr('点赛道名选正向或反向、天气和时段，点车名选车、换涂装或调整轮胎。自动选胎按发车预报决定，阵雨停后路面会逐渐变干。')}</p>
   <p>${pick('黄昏、夜晚和雨雪天会自动开灯。', 'Headlights switch on at dusk, at night and in rain or snow. ')}${touch ? tr('点车灯图标') : solo ? tr('按 H') : tr('按 H（P1）或 J（P2）')}${pick('开关头灯，暂停时可改回自动。最低巡航速度在踩油门后生效，刹车可解除。', ' to switch them. Pause to restore Auto. Cruise control engages after you accelerate and releases when you brake.')}</p>
   ${
     race.tour
       ? ''
       : race.trial
         ? `<p><b>${tr('单圈计时')}</b>　${tr('全程分为三段。与个人最快圈相比，绿色负数代表领先，红色正数代表落后。全程不冲出赛道，可获得「干净单圈」。')}</p>
   <p>${pick('冲线后继续刷圈，暂停可结束计时。影子车可按最快圈或各段最佳回放。', 'Keep lapping or end the session from Pause. Race your best lap or restart the ghost at each sector. ')}${touch ? tr('进入暂停菜单') : tr('按 G 或进入暂停菜单')}${pick('可以开关影子车。', ' to toggle the ghost.')}</p>`
         : `<p>${tr('直道跟在前车后方可借尾流提速。入弯前先减速，松开刹车再转向，回正后加速出弯。')}</p>
   <p>${solo ? tr('在比赛设置中调整 AI 人数与难度，选好赛道后再选车。') : pick('比赛设置可加入 AI 对手，选车时切换 P1 和 P2 分别换车。', 'Add AI in Race setup. Switch between P1 and P2 to choose each car.')}</p>
   <p>${pick('首辆车冲线后，其他车手还有', 'The first finisher, human or AI, starts a')} ${grace} ${pick('秒完赛，AI 夺冠也一样。全员冲线立即结算。跳过等待时，未冲线的车按剩余距离排名。', 'second countdown. Results appear as soon as everyone finishes. Skip the wait to rank unfinished cars by distance left.')}</p>`
   }
   ${touch ? '' : `<div class="shortcuts"><span><kbd>SPACE</kbd> ${tr('开始 / 暂停')}</span><span><kbd>ESC</kbd> ${tr('暂停 / 返回')}</span></div>`}
   <footer><button type="button" class="action" data-cmd="close"><span>${tr('知道了')}</span></button></footer>`
}

function paused(enabled: boolean, race: Race) {
  return `${closeBtn}${title(race.tour ? tourTitle : tr('比赛暂停'))}
    <div class="pause-tools">
      <button type="button" id="pause-sound" aria-label="${tr('声音')}"></button>
      <button type="button" id="pause-screen" aria-label="${tr('全屏')}"></button>
    </div>
    <div class="pause-list">
      <p id="lost-pad" role="status" hidden></p>
      <button class="action" type="button" data-cmd="close">${icon('play')}<span>${race.tour ? pick('继续巡游', 'Resume drive') : tr('继续比赛')}</span></button>
      ${race.tour ? `<button class="secondary" type="button" data-cmd="atlas">${icon('guide')} ${mapTitle}</button><div class="tour-return">${race.cars.map((car) => `<button class="secondary" type="button" data-cmd="return-road" data-driver="${car.id}">P${car.id + 1}　${pick('返回环线', 'Return to loop')} <kbd>${car.id === 0 ? 'R' : 'T'}</kbd></button>`).join('')}</div>` : ''}
      <button class="secondary" type="button" data-cmd="start">${icon('restart')}${tr('重新开始')}</button>
      ${guideSetting(enabled)}
      ${race.trial ? ghostOption(race.trial) : ''}
      <div class="lamp-settings">${icon('lamp')} ${tr('头灯')}
        ${race.cars
          .slice(0, race.humans)
          .map(
            (car) =>
              `<label> P${car.id + 1}<select data-driver="${car.id}" aria-label="P${car.id + 1} ${tr('头灯')}">${Object.entries(
                lampNames,
              )
                .map(
                  ([mode, label]) =>
                    `<option value="${mode}" ${mode === car.lamps ? 'selected' : ''}>${label}</option>`,
                )
                .join('')}</select></label>`,
          )
          .join('')}
      </div>
      <div class="control-links">
        <button class="secondary" type="button" data-cmd="inputs">${icon('pad')}${tr('操控设置')}</button>
        <button class="secondary" type="button" data-cmd="help">${icon('question')}${tr('操作说明')}</button>
      </div>
      ${race.firstFinish !== null ? `<button type="button" class="secondary end-race" data-cmd="skip-finish">${pick('提前结算', 'End race now')}<small>${pick('未冲线车手记为未完赛', 'Unfinished drivers get a DNF')}</small></button>` : ''}
      ${race.trial ? `<button class="secondary end-trial" type="button" data-cmd="${race.trial.sectors.length ? 'end-trial' : 'grid'}">${icon('race')}${race.trial.sectors.length ? pick('结束计时并结算', 'End session') : pick('结束计时', 'End session')}</button>` : menuBtn}
    </div>`
}

function result(race: Race) {
  const ranked = standings(race)
  const solo = race.rules.mode === 'solo'
  const hasAI = ranked.length > race.humans
  const first = ranked[0].finish
  const tie =
    first !== null &&
    ranked[1].finish !== null &&
    formatTime(first) === formatTime(ranked[1].finish) &&
    (!solo || (race.cars[0].finish !== null && formatTime(first) === formatTime(race.cars[0].finish)))
  const position = ranked.indexOf(race.cars[0]) + 1
  const headline = solo
    ? race.cars[0].finish === null
      ? pick('未能完赛', 'Did not finish')
      : position === 1
        ? tr('你赢了！')
        : english
          ? `You finished P${position}`
          : `你获得第 ${position} 名`
    : `${driverName(race, ranked[0])} ${tr('获胜')}`
  return `${finishStatus(race)}<div class="winner">${icon('trophy')}${title(tie ? (hasAI ? tr('并列冠军') : tr('双方平局')) : headline)}</div>
    <p class="summary">${trackText(race.circuit.name)}${race.circuit.reversed ? ` ${tr('· 反向')}` : ''} · ${lapCount(race.laps)}${hasAI ? ` · ${difficulties[race.rules.difficulty]} AI` : ''}</p>
    <table><thead><tr><th>${tr('车手')}</th><th>${tr('完赛时间')}</th><th>${pick('差距', 'Gap')}</th><th>${tr('最快单圈')}</th></tr></thead><tbody class="results">
    ${ranked
      .map(
        (car, i) => `<tr style="--team:${teams[car.id].color}">
      <th>${hasAI ? `<span class="place">${i + 1}</span>` : ''}<strong>${driverName(race, car)}</strong>${hasAI ? `<span class="result-car">${car.spec.short}</span>` : ''}</th>
      <td>${car.finish !== null ? formatTime(car.finish) : `<small>${tr('未完赛')}</small>`}</td>
      <td class="result-gap">${resultGap(race, car)}</td>
      <td>${car.lapTimes.length ? formatTime(Math.min(...car.lapTimes)) : '—'}</td></tr>`,
      )
      .join('')}
    </tbody></table>
    <footer>${menuBtn}<button class="action" type="button" data-cmd="start">${icon('restart')}<span>${tr('再来一局')}</span></button></footer>`
}

export function renderDialog(modal: Modal, race: Race, slot: Player, enabled: boolean) {
  switch (modal) {
    case 'atlas':
      return `${closeBtn}${title(mapTitle)}${tourMap(race)}`
    case 'inputs':
      return `${closeBtn}${title(tr('操控设置'))}<div id="input-config"></div>`
    case 'trailer':
      return trailerPanel()
    case 'fullscreen':
      return `${closeBtn}${title(tr('全屏驾驶'))}
        <div class="screen-tips">
          <section>
            <h3>${icon('share')}${tr('从主屏幕全屏启动')}</h3>
            <p>${tr('在 Safari 点「共享」→「添加到主屏幕」。如有「作为网页 App 打开」，开启后点「添加」。')}</p>
            <p>${tr('点主屏幕的 Apex Duel 图标，横屏玩。')}</p>
          </section>
          <section>
            <h3>${icon('expand')}${tr('直接在 Safari 里玩')}</h3>
            <p>${tr('点地址栏左侧的页面菜单，往下找「隐藏工具栏」。横屏发车后，游戏顶栏会自动收起。')}</p>
          </section>
        </div>
        <footer><button type="button" class="action" data-cmd="close"><span>${tr('知道了')}</span></button></footer>`
    case 'help':
      return guide(race)
    case 'setup':
      return settings(race, enabled)
    case 'shared':
      return `${closeBtn}${title(tr('比赛设置预览'))}<div id="shared-info"></div>
        <footer><button type="button" class="secondary" data-cmd="close">${tr('取消')}</button>
        <button type="button" class="action" id="apply-race">${icon('check')}<span>${tr('应用设置')}</span></button></footer>`
    case 'garage':
      return garageMenu(race, slot)
    case 'pause':
      return paused(enabled, race)
    case 'record':
      return closeBtn + trialPanel(race, mapPath(race.circuit).svg)
    case 'result':
      return race.trial ? trialPanel(race, mapPath(race.circuit).svg) : result(race)
  }
}
