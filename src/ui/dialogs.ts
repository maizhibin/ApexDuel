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
import { finishPanel } from './appearance.ts'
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
const closeBtn = `<button type="button" data-cmd="close" class="close" aria-label="关闭">${icon('close')}</button>`
const menuBtn = '<button class="secondary" type="button" data-cmd="grid">返回发车区</button>'
const title = (label: string) => `<h2 id="modal-title">${label}</h2>`

function guideSetting(enabled: boolean) {
  return `<div class="guide-setting">
    <label for="guide-option">最佳路线引导线</label>
    <div class="guide-key" id="guide-key"><span>正常</span><span>收油</span><span>刹车</span></div>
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
  return `${closeBtn}<div class="settings-heading">${title('比赛设置')}${directionPanel(circuit)}
      <button type="button" id="daily" aria-label="填入今日推荐" title="填入当前模式的今日推荐，确认设置后保存">
        ${icon('calendar')}<span><b>今日</b>推荐</span>
      </button>
    </div>
    <form id="options">
      ${layoutPanel(circuit)}
      <div class="race-fields">
      ${
        race.trial
          ? trialSetup(race.trial)
          : `
      ${field('laps', '比赛圈数', { 1: '1 圈', 3: '3 圈', 5: '5 圈' }, laps)}
      ${field('opponents', 'AI 对手', solo ? { 1: '1 名', 3: '3 名', 5: '5 名' } : { 0: '关闭', 2: '2 名', 4: '4 名' }, opponents)}
      ${field('difficulty', 'AI 难度', difficulties, rules.difficulty)}`
      }
      </div>
      <div class="conditions">
      ${field('weather', '天气', weatherNames, rules.weather)}
      ${field('time', '时段', timeNames, rules.time)}
      <div id="forecast" aria-live="polite">${forecast(rules.weather)}</div>
      </div>
      ${guideSetting(enabled)}
      <footer>${shareButton()}<button type="submit" class="action">${icon('check')}<span>确认设置</span></button></footer>
    </form>`
}

function garageMenu(race: Race, slot: Player) {
  const selected = race.cars[slot].model
  return `${closeBtn}
    <div class="garage-title p${slot + 1}"><strong>P${slot + 1}</strong>${title('车库')}
      <div class="garage-tabs">
        <button type="button" data-cmd="models" aria-controls="models">${icon('chase')}选车 <b>${garage.length}</b></button>
        <button id="paint" type="button" data-cmd="appearance" aria-controls="appearance">${icon('paint')}涂装</button>
        <button id="tune" type="button" data-cmd="tuning" aria-controls="tuning">${icon('tune')}<span><b>轮胎与</b>调校</span></button>
        <button id="presets-tab" type="button" data-cmd="presets" aria-controls="presets">${icon('presets')}方案</button>
      </div>
    </div>
    <form id="garage-options">
      <div class="workshop">
        <fieldset id="models" class="models" aria-label="车型">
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
        <section id="presets" aria-label="P${slot + 1} 存车方案" hidden>
          <div class="preset-list" id="preset-list"></div>
          <div class="preset-message" id="preset-message" role="status"></div>
        </section>
        <div class="exhibition">
          <div id="vehicle-info" aria-live="polite"></div>
          <div id="studio"></div>
          <div class="drag-hint">${icon('rotate')} 拖动旋转</div>
        </div>
      </div>
      <footer><div id="performance"></div><button class="action" type="submit">${icon('check')}<span>确认选车</span></button></footer>
    </form>`
}

export function vehicleInfo(spec: Vehicle, result: ReturnType<typeof measureSetup>) {
  const { target, seconds, metres, lateralG } = result
  const stats: [string, string, number, string][] = [
    ['极速', `${Math.round(spec.top * 3.6)} km/h`, spec.top / 100, '最高车速'],
    [
      `0–${target}`,
      Number.isFinite(seconds) ? `${seconds.toFixed(2)} 秒` : '未达速',
      target / 50 / seconds,
      `起步至 ${target} km/h 的时间`,
    ],
    ['过弯', `${lateralG.toFixed(2)} g`, lateralG / 2.65, `${target} km/h 时的理论横向抓地力`],
    [
      `${target}–0`,
      Number.isFinite(metres) ? `${metres.toFixed(1)} 米` : '未刹停',
      (16 * (target / 100) ** 2) / metres,
      `从 ${target} km/h 刹停的距离`,
    ],
  ]
  const info = `<h3>${spec.name}</h3><p>${spec.engine}<i></i>${spec.character}</p>`
  const bars = stats
    .map(
      ([label, reading, value, title]) =>
        `<div title="${title}"><span>${label}</span><i><b style="width:${clamp(value * 100, 0, 100).toFixed(1)}%"></b></i><strong>${reading}</strong></div>`,
    )
    .join('')
  return { info, bars }
}

function guide(race: Race) {
  const solo = race.humans === 1
  const touch = document.body.hasAttribute('data-touch')
  const driving = touch
    ? `<p><b>左手转向</b>　左右推摇杆，轻推微调，推到边缘打满方向，松手回正。</p>
       <p><b>右手控速</b>　按住油门加速，直接滑到刹车就能边转弯边减速。停车后继续按住刹车可倒车。</p>`
    : `<div class="help-players">
    <div class="p1"><strong>P1</strong>${keySet(0, false)}</div>
    <div class="${solo ? 'p1' : 'p2'}"><strong>${solo ? '或' : 'P2'}</strong>${keySet(1, false)}</div>
   </div>
   <p>${solo ? '单人可任选一组按键。' : ''}按住 W 或 ↑ 加速，用 A / D 或 ← / → 转向。按 S 或 ↓ 刹车，停车后继续按住可倒车。</p>`
  return `${closeBtn}${title('操作说明')}${driving}
   ${spotterOption()}
   <p><b>手柄</b>　连好蓝牙或 2.4G 接收器后，按任意键唤醒。左摇杆转向，RT 加速，LT 刹车，停车后深按片刻倒车。Y 切视角，X 开关头灯，RB 开关引导线，菜单键开始或暂停。</p>
   <p>十字键选菜单，A 确认，B 返回。点「操控」或按手柄的视图键分配设备，双人可以混用手柄、键盘和触控。</p>
   <p><b>手动挡</b>　在车库调校中开启。升挡 / 降挡用 P1 的 E / Q、P2 的 P / O、手柄 A / B 或触屏 ＋ / −。每次只换一挡，停车自动回到一挡。降挡保护亮起时先减速。</p>
   <p>${touch ? '点视角按钮' : `点视角按钮或按 ${solo ? 'C' : 'C（P1）或 M（P2）'}`}，依次切换跟车、车内、前车窗和前保险杠视角。${touch ? '' : '按住 Shift 可反向切换。'}</p>
   <p>${touch ? '点顶部暂停键，在暂停菜单里开关最佳路线引导线。' : '按 L 或点顶部「引导线」开关最佳路线。'}看车前的箭头，绿色表示速度合适，黄色提示收油，红色提示刹车。双人分屏按各自车速变色。</p>
   <p>点赛道名选正向或反向、天气和时段，点车名选车、换涂装或调整轮胎。自动选胎按发车预报决定，阵雨停后路面会逐渐变干。</p>
   <p>黄昏、夜晚和雨雪天会自动开灯。${touch ? '点车灯图标' : solo ? '按 H' : '按 H（P1）或 J（P2）'}开关头灯，暂停时可改回自动。最低巡航速度在踩油门后生效，刹车可解除。</p>
   ${
     race.trial
       ? `<p><b>单圈计时</b>　全程分为三段。与个人最快圈相比，绿色负数代表领先，红色正数代表落后。全程不冲出赛道，可获得「干净单圈」。</p>
   <p>跑完第一圈后，影子车会在下次挑战时重现你最快的一圈。${touch ? '进入暂停菜单' : '按 G 或进入暂停菜单'}可以开关影子车。</p>`
       : `<p>直道跟在前车后方可借尾流提速。入弯前先减速，松开刹车再转向，回正后加速出弯。</p>
   <p>${solo ? '在发车区选择赛车，点右上角调整 AI 人数与难度。跑完全部圈数后按冲线顺序结算。' : `点车型名称分别换车，点赛道名称可加入 AI 对手。首位玩家冲线后，另一位还有 ${grace} 秒完赛。AI 先冲线不会触发倒计时。`}</p>`
   }
   ${touch ? '' : '<div class="shortcuts"><span><kbd>SPACE</kbd> 开始 / 暂停</span><span><kbd>ESC</kbd> 暂停 / 返回</span></div>'}
   <footer><button type="button" class="action" data-cmd="close"><span>知道了</span></button></footer>`
}

function paused(enabled: boolean, race: Race) {
  return `${closeBtn}${title('比赛暂停')}
    <div class="pause-tools">
      <button type="button" id="pause-sound" aria-label="声音"></button>
      <button type="button" id="pause-screen" aria-label="全屏"></button>
    </div>
    <div class="pause-list">
      <p id="lost-pad" role="status" hidden></p>
      <button class="action" type="button" data-cmd="close">${icon('play')}<span>继续比赛</span></button>
      <button class="secondary" type="button" data-cmd="start">${icon('restart')}重新开始</button>
      ${guideSetting(enabled)}
      ${race.trial ? ghostOption(race.trial) : ''}
      <div class="lamp-settings">${icon('lamp')} 头灯
        ${race.cars
          .slice(0, race.humans)
          .map(
            (car) =>
              `<label> P${car.id + 1}<select data-driver="${car.id}" aria-label="P${car.id + 1} 头灯">${Object.entries(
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
        <button class="secondary" type="button" data-cmd="inputs">${icon('pad')}操控设置</button>
        <button class="secondary" type="button" data-cmd="help">${icon('question')}操作说明</button>
      </div>
      ${menuBtn}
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
    ? position === 1
      ? '你赢了！'
      : `你获得第 ${position} 名`
    : `${driverName(race, ranked[0])} 获胜`
  return `<div class="winner">${icon('trophy')}${title(tie ? (hasAI ? '并列冠军' : '双方平局') : headline)}</div>
    <p class="summary">${race.circuit.name}${race.circuit.reversed ? ' · 反向' : ''} · ${race.laps} 圈${hasAI ? ` · ${difficulties[race.rules.difficulty]} AI` : ''}</p>
    <table><thead><tr><th>车手</th><th>完赛时间</th><th>最快单圈</th></tr></thead><tbody class="results">
    ${ranked
      .map(
        (car, i) => `<tr style="--team:${teams[car.id].color}">
      <th>${hasAI ? `<span class="place">${i + 1}</span>` : ''}<strong>${driverName(race, car)}</strong>${hasAI ? `<span class="result-car">${car.spec.short}</span>` : ''}</th>
      <td>${car.finish !== null ? formatTime(car.finish) : hasAI ? `<small>还差 ${Math.max(1, Math.round(race.circuit.length * race.laps - car.distance))} m</small>` : '<small>未完赛</small>'}</td>
      <td>${car.lapTimes.length ? formatTime(Math.min(...car.lapTimes)) : '—'}</td></tr>`,
      )
      .join('')}
    </tbody></table>
    <footer>${menuBtn}<button class="action" type="button" data-cmd="start">${icon('restart')}<span>再来一局</span></button></footer>`
}

export function renderDialog(modal: Modal, race: Race, slot: Player, enabled: boolean) {
  switch (modal) {
    case 'inputs':
      return `${closeBtn}${title('操控设置')}<div id="input-config"></div>`
    case 'trailer':
      return trailerPanel()
    case 'fullscreen':
      return `${closeBtn}${title('全屏驾驶')}
        <div class="screen-tips">
          <section>
            <h3>${icon('share')}从主屏幕全屏启动</h3>
            <p>在 Safari 点「共享」→「添加到主屏幕」。如有「作为网页 App 打开」，开启后点「添加」。</p>
            <p>点主屏幕的 Apex Duel 图标，横屏玩。</p>
          </section>
          <section>
            <h3>${icon('expand')}直接在 Safari 里玩</h3>
            <p>点地址栏左侧的页面菜单，往下找「隐藏工具栏」。横屏发车后，游戏顶栏会自动收起。</p>
          </section>
        </div>
        <footer><button type="button" class="action" data-cmd="close"><span>知道了</span></button></footer>`
    case 'help':
      return guide(race)
    case 'setup':
      return settings(race, enabled)
    case 'shared':
      return `${closeBtn}${title('比赛设置预览')}<div id="shared-info"></div>
        <footer><button type="button" class="secondary" data-cmd="close">取消</button>
        <button type="button" class="action" id="apply-race">${icon('check')}<span>应用设置</span></button></footer>`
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
