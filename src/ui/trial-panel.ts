import { formatTime, type Race } from '../game/race.ts'
import { assistLabel, timeNames, weatherNames } from '../game/setup.ts'
import { isRecord, type RecordLap, type Trial, timeDelta } from '../game/trial.ts'
import { icon } from './icons.ts'

const duration = (lap: RecordLap, i: number) => lap.splits[i] - (lap.splits[i - 1] ?? 0)
const color = (delta: number) => (delta < -0.0005 ? 'ahead' : delta > 0.0005 ? 'behind' : 'equal')
const diff = (delta: number) => {
  const n = Math.round(delta * 1000)
  return `${n < 0 ? '−' : n > 0 ? '+' : '±'}${(Math.abs(n) / 1000).toFixed(3)}`
}

export function ghostOption(trial: Trial) {
  return `<div class="guide-setting ghost-pref"><label for="ghost-option">影子车</label>
    <input type="checkbox" role="switch" id="ghost-option" name="ghost" ${trial.visible ? 'checked' : ''}>
  </div>`
}

export function trialSetup(trial: Trial) {
  return `<div class="trial-intro">
    <strong>${icon('timer')}单圈计时赛</strong>
    <p>静止发车，独享赛道。完赛后，再来一圈挑战自己的最快纪录。</p>
    ${ghostOption(trial)}
  </div>`
}

function segments(lap: RecordLap, best?: RecordLap) {
  return `<div class="split-report">${[0, 1, 2]
    .map((i) => {
      const t = duration(lap, i)
      const delta = best ? t - duration(best, i) : 0
      return `<section class="${color(delta)}"><small>S${i + 1}</small><strong>${formatTime(t)}</strong>${best ? `<em>${diff(delta)} s</em>` : ''}</section>`
    })
    .join('')}</div>`
}

export function trialPanel(race: Race, map: string) {
  const trial = race.trial
  if (!trial) return ''
  const { best, result } = trial
  const lap = result ?? best
  const record = isRecord(trial)
  const headline = !result ? '我的纪录' : !best ? '首次完赛' : record ? '刷新个人纪录' : '计时完成'
  const delta = result && best ? result.time - best.time : undefined
  const { weather, time } = race.rules
  const aids = assistLabel(race.cars[0].kit)
  return `<div class="trial-report">
    <header>${icon(record ? 'trophy' : 'timer')}<h2 id="modal-title">${headline}</h2>
      ${aids ? `<span class="trial-aids">${aids}</span>` : '<span>TIME TRIAL</span>'}</header>
    <section class="timing-card">
      <div><div class="trial-location">${race.circuit.name} · ${race.circuit.reversed ? '反向' : '正向'}</div>
      <div class="trial-equipment">${race.cars[0].spec.name}　${weatherNames[weather]} · ${timeNames[time]}</div>
      <div class="trial-time"><time>${lap ? formatTime(lap.time) : '--:--.---'}</time>
      ${delta === undefined ? '' : `<strong class="${color(delta)}">${diff(delta)} s</strong>`}</div></div>
      ${map}
    </section>
    ${
      lap
        ? `<div class="split-meta"><span>${result && best ? `上次最佳　<b>${formatTime(best.time)}</b>` : '分段用时'}</span>
      <span>极速　<b>${lap.speed} km/h</b></span>${lap.clean ? '<span class="clean-run">干净单圈</span>' : ''}</div>
      ${segments(lap, result ? best : undefined)}`
        : '<p>这里会记下你的最快一圈和三个计时段。完赛一次就能解锁自己的影子车。</p>'
    }
    ${
      !result
        ? `<p>纪录按赛道、方向、车型、天气、时段和 ABS / TCS 组合区分。更换轮胎后仍能挑战同一圈。</p>
    ${ghostOption(trial)}
    ${best && !trial.reference ? '<small>本地只保留了分段时间。刷新纪录后可重新生成影子车。</small>' : ''}`
        : record && !trial.persisted
          ? '<p role="status">浏览器未能写入纪录，本次打开游戏期间仍可挑战。</p>'
          : !best
            ? '<p>再跑一圈，试试能否超越自己的影子车。</p>'
            : ''
    }
  </div>
  <footer>${result ? `<button class="secondary" type="button" data-cmd="grid">返回发车区</button>` : ''}
  <button type="button" class="action" data-cmd="${result ? 'start' : 'close'}">${icon(result ? 'restart' : 'check')}<span>${result ? '再次挑战' : '完成'}</span></button></footer>`
}

export function timingHUD(root: HTMLElement) {
  const get = (selector: string) => root.querySelector(selector) as HTMLElement
  const number = get('.delta')
  const compare = get('.best-time')
  const sectors = [...root.querySelectorAll<HTMLElement>('i')]
  const flag = get('.ghost-flag')
  let last: Trial | undefined
  let previous = ''
  return (race: Race) => {
    const trial = race.trial
    root.hidden = !trial || race.phase !== 'racing'
    if (!trial || root.hidden) return
    if (last !== trial) {
      last = trial
      previous = ''
      compare.textContent = trial.best ? formatTime(trial.best.time) : '首圈建档'
      compare.parentElement?.toggleAttribute('data-empty', !trial.best)
      flag.hidden = !trial.reference || !trial.visible
    }
    const delta = timeDelta(trial, race.cars[0].distance, race.elapsed)
    const count = trial.splits.length
    const split = count > 0 && race.elapsed - trial.splits[count - 1] < 2.4
    const difference =
      split && trial.best ? trial.splits[count - 1] - trial.best.splits[count - 1] : delta
    const label = `S${count + Number(!split)}　${difference !== undefined ? diff(difference) : split ? formatTime(trial.splits[count - 1] - (trial.splits[count - 2] ?? 0)) : '计时中'}`
    if (previous !== label) {
      previous = label
      number.textContent = label
      number.className = `delta ${color(difference ?? 0)}`
      for (const [i, node] of sectors.entries()) {
        if (i >= count) node.className = i === count ? 'active' : ''
        else {
          const t = trial.splits[i] - (trial.splits[i - 1] ?? 0)
          node.className = trial.best ? color(t - duration(trial.best, i)) : 'complete'
        }
      }
    }
    flag.hidden = !trial.reference || !trial.visible
  }
}
