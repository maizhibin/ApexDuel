import { trialMedals } from '../game/medals.ts'
import { formatTime, type Race } from '../game/race.ts'
import { assistLabel, timeNames, weatherNames } from '../game/setup.ts'
import { isRecord, type RecordLap, type Trial, timeDelta } from '../game/trial.ts'
import { english, pick, tr, trackText } from '../i18n.ts'
import { osm } from './city.ts'
import { icon } from './icons.ts'

const duration = (lap: RecordLap, i: number) => lap.splits[i] - (lap.splits[i - 1] ?? 0)
const color = (delta: number) => (delta < -0.0005 ? 'ahead' : delta > 0.0005 ? 'behind' : 'equal')
const diff = (delta: number) => {
  const n = Math.round(delta * 1000)
  return `${n < 0 ? '−' : n > 0 ? '+' : '±'}${(Math.abs(n) / 1000).toFixed(3)}`
}

export function ghostOption(trial: Trial) {
  return `<div class="guide-setting ghost-pref"><label for="ghost-option">${tr('影子车')}</label>
    <input type="checkbox" role="switch" id="ghost-option" name="ghost" ${trial.visible ? 'checked' : ''}>
  </div>`
}

export function trialSetup(trial: Trial) {
  return `<div class="trial-intro">
    <strong>${icon('timer')}${tr('单圈计时赛')}</strong>
    <p>${tr('静止发车，独享赛道。完赛后，再来一圈挑战自己的最快纪录。')}</p>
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

const medalIcon = `<svg viewBox="0 0 20 24" fill="currentColor" aria-hidden="true">
  <path d="M1 0h6l3 5-5 2zM13 0h6l-4 7-5-2z"/>
  <circle cx="10" cy="14.5" r="8" stroke="currentColor" stroke-width="1.8" fill="none"/>
  <path d="m10 9 1.7 3.5 3.9.5-2.8 2.8.6 3.8-3.4-1.8-3.4 1.8.6-3.8L4.4 13l3.9-.5z"/>
</svg>`

function medalReport(race: Race, lap?: RecordLap) {
  const { targets, earned, next, gap } = trialMedals(race.circuit, race.rules, lap?.time)
  const title = earned
    ? `${race.trial?.result ? pick('本圈', 'Lap · ') : pick('已获', 'Best · ')}${earned.name}`
    : lap
      ? race.trial?.result
        ? tr('本圈未获牌')
        : tr('尚未获牌')
      : tr('首圈目标')
  const hint =
    next && gap !== undefined
      ? english
        ? `${(gap / 1000).toFixed(3)} s to ${next.name}`
        : `距${next.name} ${(gap / 1000).toFixed(3)} 秒`
      : next?.name
  const progress = `<div class="medal-progress"><b data-medal="${earned?.id ?? ''}">${title}</b>${hint ? `<span>${hint}</span>` : ''}</div>`
  const times = `<div class="trial-medals" role="group" aria-label="${tr('奖牌目标用时')}">${targets
    .map(
      (t) => `<div data-medal="${t.id}"${t === earned ? ' data-earned' : ''}>
      <b>${medalIcon}${t.name}</b><time>${formatTime(t.ms / 1000)}</time>
    </div>`,
    )
    .join('')}</div>`
  return { progress, times }
}

export function trialPanel(race: Race, map: string) {
  const trial = race.trial
  if (!trial) return ''
  const { best, result } = trial
  const lap = result ?? best
  const medals = medalReport(race, lap)
  const record = isRecord(trial)
  const headline = !result
    ? tr('我的纪录')
    : !best
      ? tr('首次完赛')
      : record
        ? tr('刷新个人纪录')
        : tr('计时完成')
  const delta = result && best ? result.time - best.time : undefined
  const { weather, time } = race.rules
  const aids = assistLabel(race.cars[0].kit)
  return `<div class="trial-report">
    <header>${icon(record ? 'trophy' : 'timer')}<h2 id="modal-title">${headline}</h2>
      ${aids ? `<span class="trial-aids">${aids}</span>` : '<span>TIME TRIAL</span>'}</header>
    <section class="timing-card">
      <div><div class="trial-location">${trackText(race.circuit.name)} · ${race.circuit.reversed ? tr('反向') : tr('正向')}</div>
      <div class="trial-equipment">${race.cars[0].spec.name}　${weatherNames[weather]} · ${timeNames[time]}</div>
      <div class="trial-time"><time>${lap ? formatTime(lap.time) : '--:--.---'}</time>
      ${delta === undefined ? '' : `<strong class="${color(delta)}">${diff(delta)} s</strong>`}</div>${medals.progress}</div>
      ${map}
      ${medals.times}
      ${race.circuit.series === 'city' || race.circuit.series === 'ring' ? osm : ''}
    </section>
    ${
      lap
        ? `<div class="split-meta"><span>${result && best ? `${tr('上次最佳')}　<b>${formatTime(best.time)}</b>` : tr('分段用时')}</span>
      <span>${tr('极速')}　<b>${lap.speed} km/h</b></span>${lap.clean ? `<span class="clean-run">${tr('干净单圈')}</span>` : ''}</div>
      ${segments(lap, result ? best : undefined)}`
        : `<p>${tr('这里会记下你的最快一圈和三个计时段。完赛一次就能解锁自己的影子车。')}</p>`
    }
    ${
      !result
        ? `<p>${tr('纪录按赛道、方向、车型、天气、时段、换挡方式和 ABS / TCS 组合区分。')}</p>
    ${best && !trial.reference ? `<small>${tr('当前纪录没有影子车，刷新纪录后可生成。')}</small>` : ''}`
        : record && !trial.persisted
          ? `<p role="status">${tr('浏览器未能写入纪录，本次打开游戏期间仍可挑战。')}</p>`
          : !best
            ? `<p>${tr('再跑一圈，试试能否超越自己的影子车。')}</p>`
            : ''
    }
  </div>
  <footer>${result ? `<button class="secondary" type="button" data-cmd="grid">${tr('返回发车区')}</button>` : ghostOption(trial)}
  <button type="button" class="action" data-cmd="${result ? 'start' : 'close'}">${icon(result ? 'restart' : 'check')}<span>${result ? tr('再次挑战') : tr('完成')}</span></button></footer>`
}

export function timingHUD(root: HTMLElement) {
  const get = (selector: string) => root.querySelector(selector) as HTMLElement
  const number = get('.delta')
  const compare = get('.best-time')
  const sectors = [...root.querySelectorAll<HTMLElement>('i')]
  const flag = get('.ghost-flag')
  const target = get('.hud-medal')
  let last: Trial | undefined
  let previous = ''
  return (race: Race) => {
    const trial = race.trial
    root.hidden = !trial || race.phase !== 'racing'
    if (!trial || root.hidden) return
    if (last !== trial) {
      last = trial
      previous = ''
      const { next } = trialMedals(race.circuit, race.rules, trial.best?.time)
      target.hidden = !next
      if (next) {
        target.dataset.medal = next.id
        target.innerHTML = `${medalIcon}${next.name}<time>${formatTime(next.ms / 1000)}</time>`
      }
      compare.textContent = trial.best ? formatTime(trial.best.time) : tr('首圈建档')
      compare.parentElement?.toggleAttribute('data-empty', !trial.best)
      flag.hidden = !trial.reference || !trial.visible
    }
    const delta = timeDelta(trial, race.cars[0].distance, race.elapsed)
    const count = trial.splits.length
    const split = count > 0 && race.elapsed - trial.splits[count - 1] < 2.4
    const difference =
      split && trial.best ? trial.splits[count - 1] - trial.best.splits[count - 1] : delta
    const label = `S${count + Number(!split)}　${difference !== undefined ? diff(difference) : split ? formatTime(trial.splits[count - 1] - (trial.splits[count - 2] ?? 0)) : tr('计时中')}`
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
