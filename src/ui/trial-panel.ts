import { liveMedal, trialMedals } from '../game/medals.ts'
import { formatTime, type Race } from '../game/race.ts'
import { assistLabel, timeNames, weatherNames } from '../game/setup.ts'
import { isRecord, type RecordLap, type Trial, timeDelta, timeGap } from '../game/trial.ts'
import { english, pick, tr, trackText } from '../i18n.ts'
import { osm } from './city.ts'
import { icon } from './icons.ts'

const color = (delta: number) => (delta < -0.0005 ? 'ahead' : delta > 0.0005 ? 'behind' : 'equal')
const diff = (delta: number) => {
  const n = Math.round(delta * 1000)
  return `${n < 0 ? '−' : n > 0 ? '+' : '±'}${(Math.abs(n) / 1000).toFixed(3)}`
}

export function ghostOption(trial: Trial) {
  return `<div class="guide-setting ghost-pref"><label for="ghost-option">${tr('影子车')}</label>
    <select name="ghost-mode" aria-label="${pick('影子车参照', 'Ghost target')}">
      <option value="lap" ${trial.bySector ? '' : 'selected'}>${pick('最快圈', 'Best lap')}</option>
      <option value="sector" ${trial.bySector ? 'selected' : ''}>${pick('最快分段', 'Best sectors')}</option>
    </select>
    <input type="checkbox" role="switch" id="ghost-option" name="ghost" ${trial.visible ? 'checked' : ''}>
  </div>`
}

export function trialSetup(trial: Trial) {
  return `<div class="trial-intro">
    <strong>${icon('timer')}${pick('连续计时赛', 'Time Trial')}</strong>
    <p>${pick('过线继续下一圈。暂停可结束计时，保留最快圈和各段最佳。', 'Keep lapping. End from Pause to review your best lap and sectors.')}</p>
    ${ghostOption(trial)}
  </div>`
}

function segments(trial: Trial, session: boolean) {
  const records = session ? trial.sectors : trial.targets
  if (!records.length) return ''
  return `<div class="split-report" aria-label="${pick('最佳分段', 'Best sectors')}">${[0, 1, 2]
    .map((i) => {
      const mark = records[i]
      const prev = session ? trial.priorSectors[i] : undefined
      const delta = mark && prev ? timeGap(mark.time, prev.time) : undefined
      const lap = session && trial.sectorLaps[i]
      return `<section class="${delta === undefined ? '' : color(delta)}">
        <small>S${i + 1}${lap ? `<span> · L${lap}</span>` : ''}</small>
        <strong>${mark ? formatTime(mark.time) : '—'}</strong>
        ${delta === undefined ? '' : `<em>${diff(delta)} s</em>`}
      </section>`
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
    ? `${race.trial?.result ? pick('最快圈', 'Best lap · ') : pick('已获', 'Best · ')}${earned.name}`
    : lap
      ? race.trial?.result
        ? pick('本次未获牌', 'No medal this session')
        : tr('尚未获牌')
      : race.phase === 'finished'
        ? pick('未完成整圈', 'No complete lap')
        : tr('首圈目标')
  const hint =
    next && gap !== undefined
      ? english
        ? `${(gap / 1000).toFixed(3)} s to ${next.name}`
        : `距${next.name} ${(gap / 1000).toFixed(3)} 秒`
      : lap || race.phase !== 'finished'
        ? next?.name
        : undefined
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
  const { prior, result } = trial
  const session = race.phase === 'finished'
  const lap = session ? result : trial.best
  const medals = medalReport(race, lap)
  const record = isRecord(trial)
  const headline = !session
    ? tr('我的纪录')
    : !result
      ? pick('分段成绩', 'Sector times')
      : !prior && trial.completed === 1
        ? tr('首次完赛')
        : record
          ? tr('刷新个人纪录')
          : tr('计时完成')
  const delta = result && prior ? timeGap(result.time, prior.time) : undefined
  const { weather, time } = race.rules
  const aids = assistLabel(race.cars[0].kit)
  const label =
    session && result
      ? english
        ? `Fastest · Lap ${trial.bestLap} of ${trial.completed}`
        : `最快圈 · 第 ${trial.bestLap} 圈 / 共 ${trial.completed} 圈`
      : ''
  const hasSplits = (session ? trial.sectors : trial.targets).length > 0
  return `<div class="trial-report">
    <header>${icon(record ? 'trophy' : 'timer')}<h2 id="modal-title">${headline}</h2>
      ${aids ? `<span class="trial-aids">${aids}</span>` : '<span>TIME TRIAL</span>'}</header>
    <section class="timing-card">
      <div><div class="trial-location">${trackText(race.circuit.name)} · ${race.circuit.reversed ? tr('反向') : tr('正向')}</div>
      <div class="trial-equipment">${race.cars[0].spec.name}　${weatherNames[weather]} · ${timeNames[time]}</div>
      ${label ? `<div class="lap-winner">${label}</div>` : ''}
      <div class="trial-time"><time>${lap ? formatTime(lap.time) : '--:--.---'}</time>
      ${delta === undefined ? '' : `<strong class="${color(delta)}">${diff(delta)} s</strong>`}</div>${medals.progress}</div>
      ${map}
      ${medals.times}
      ${race.circuit.series === 'city' || race.circuit.series === 'ring' ? osm : ''}
    </section>
    ${
      hasSplits
        ? `<div class="split-meta"><span>${session ? pick('本次最佳分段', 'Session sectors') : pick('个人最佳分段', 'Best sectors')}</span>
      ${lap ? `<span>${tr('极速')}　<b>${lap.speed} km/h</b></span>` : ''}${lap?.clean ? `<span class="clean-run">${tr('干净单圈')}</span>` : ''}</div>
      ${segments(trial, session)}`
        : `<p>${pick('完成一圈就会出现影子车。每次过线继续计时，暂停后可以结算。', 'Complete a lap to unlock your ghost. Keep driving, then end your session from Pause.')}</p>`
    }
    ${
      !session
        ? `<p>${tr('纪录按赛道、方向、车型、天气、时段、换挡方式和 ABS / TCS 组合区分。')}</p>
    ${lap && !trial.reference ? `<small>${tr('当前纪录没有影子车，刷新纪录后可生成。')}</small>` : ''}`
        : trial.revision && !trial.persisted
          ? `<p role="status">${tr('浏览器未能写入纪录，本次打开游戏期间仍可挑战。')}</p>`
          : ''
    }
  </div>
  <footer>${session ? `<button class="secondary" type="button" data-cmd="grid">${tr('返回发车区')}</button>` : ghostOption(trial)}
  <button type="button" class="action" data-cmd="${session ? 'start' : 'close'}">${icon(session ? 'restart' : 'check')}<span>${session ? tr('再次挑战') : tr('完成')}</span></button></footer>`
}

export function timingHUD(root: HTMLElement) {
  const get = (selector: string) => root.querySelector(selector) as HTMLElement
  const number = get('.delta')
  const compare = get('.best-time')
  const sectors = [...root.querySelectorAll<HTMLElement>('i')]
  const flag = get('.ghost-flag')
  const target = get('.hud-medal')
  let last: Trial | undefined
  let targets: ReturnType<typeof trialMedals>['targets'] = []
  let previous = ''
  let prevBest: RecordLap | undefined
  return (race: Race) => {
    const trial = race.trial
    root.hidden = !trial || race.phase !== 'racing'
    if (!trial || root.hidden) return
    const lapTime = race.elapsed - trial.lapStart
    if (last !== trial) {
      previous = ''
      targets = trialMedals(race.circuit, race.rules).targets
      target.removeAttribute('data-medal')
    }
    if (last !== trial || prevBest !== trial.best) {
      compare.textContent = trial.best ? formatTime(trial.best.time) : tr('首圈建档')
      compare.parentElement?.toggleAttribute('data-empty', !trial.best)
      prevBest = trial.best
    }
    last = trial
    const medal = liveMedal(targets, lapTime)
    if (target.dataset.medal !== (medal?.id ?? 'none')) {
      target.dataset.medal = medal?.id ?? 'none'
      target.innerHTML = medal
        ? `${medalIcon}${medal.name}<time>${formatTime(medal.ms / 1000)}</time>`
        : pick('本圈已超时', 'Target missed')
    }
    const count = trial.splits.length
    const split = count > 0 && lapTime - trial.splits[count - 1] < 2.4
    const difference = split
      ? trial.changes[count - 1]
      : timeDelta(trial, race.cars[0].distance, race.elapsed)
    const label = `S${count + Number(!split)}　${difference !== undefined ? diff(difference) : split ? formatTime(trial.splits[count - 1] - (trial.splits[count - 2] ?? 0)) : tr('计时中')}`
    if (previous !== label) {
      previous = label
      number.textContent = label
      number.className = `delta ${color(difference ?? 0)}`
      for (const [i, node] of sectors.entries()) {
        const change = trial.changes[i]
        node.className =
          i >= count ? (i === count ? 'active' : '') : change === undefined ? 'complete' : color(change)
      }
    }
    flag.hidden = !(trial.bySector ? trial.traces[count] : trial.reference) || !trial.visible
    flag.classList.toggle('sector-ghost', trial.bySector)
  }
}
