import { circuitFor } from '../game/circuit.ts'
import {
  allCups,
  awards,
  type Championship,
  calendar,
  championshipTable,
  distanceKm,
  driverLabel,
  enterCup,
  finished,
  humanCount,
} from '../game/cup.ts'
import { formatTime, type Race } from '../game/race.ts'
import { timeNames, weatherNames } from '../game/setup.ts'
import { difficulties, type Rules, teams, vehicles } from '../game/vehicles.ts'
import { english, pick, tr, trackText } from '../i18n.ts'
import type { CupBook } from './cup-book.ts'
import { finishStatus, resultGap } from './finish-board.ts'
import { mapPath } from './hud.ts'
import { icon } from './icons.ts'

const secondary = (cmd: string, name: string) =>
  `<button type="button" class="secondary" data-cmd="${cmd}">${name}</button>`
const primary = (cmd: string, name: string, mark: 'race' | 'restart' | 'trophy' = 'race') =>
  `<button type="button" class="action" data-cmd="${cmd}">${icon(mark)}<span>${name}</span></button>`
const seriesLabel = (cup: Championship) =>
  `${calendar[cup.id].title} · ${cup.mode === 'solo' ? tr('单人') : tr('双人')} · ${difficulties[cup.difficulty]}`
const title = (text: string) => `<h2 id="modal-title">${icon('trophy')}${text}</h2>`

export function cupMenu(book: CupBook, rules: Rules, confirm = false) {
  const { choice } = book
  const { id, mode, difficulty } = choice
  const current = book.find()
  const pending = current && !finished(current) ? current : undefined
  const team = pending ?? enterCup(choice, rules, current)
  if (confirm && pending)
    return `<div class="cup-confirm">${title(tr('重新开始本届杯赛？'))}
    <p>${seriesLabel(pending)}${pick('，已完成', ' · Rounds completed')} ${pending.rounds.length}${pick(' 站。本届积分将清零，以发车区当前车型重新参赛。历届最佳名次会保留。', '. This resets your points and uses the cars on the grid. Personal bests are kept.')}</p>
    <footer>${secondary('cup-reset', tr('重新开始'))}${primary('cup-back', tr('保留进度'), 'trophy')}</footer></div>`
  const next = team.rounds.length
  const cards = allCups
    .map((series) => {
      const prior = book.find({ ...choice, id: series })
      const played = prior && !finished(prior)
      const medal = prior?.best.length ? Math.min(...prior.best) : undefined
      const note = played
        ? `${tr('进行中 ·')} ${prior.rounds.length}/3`
        : medal
          ? english
            ? `Best P${medal}`
            : `最佳 第 ${medal} 名`
          : `${distanceKm(series).toFixed(1)} km`
      return `<button type="button" data-series="${series}" id="series-${series}" aria-pressed="${id === series}">
      <i></i><b>${calendar[series].title}</b><small>${note}</small>
      ${medal && medal <= 3 ? `<span data-medal="${medal}">${icon('trophy')}</span>` : ''}
    </button>`
    })
    .join('')
  const stages = calendar[id].stages
    .map((s, i) => {
      const c = circuitFor(s.route, s.reversed)
      const round = team.rounds[i]
      const score = round
        ? team.lineUp
            .slice(0, humanCount(mode))
            .map(
              (_, k) =>
                `P${k + 1} ${english ? `· P${round.indexOf(k) + 1}` : `第${round.indexOf(k) + 1}名`}`,
            )
            .join(' · ')
        : null
      return `<div class="cup-stage ${i === next ? 'current' : round ? 'past' : ''}">
      <b>${round ? icon('check') : `0${i + 1}`}</b>${mapPath(c).svg}
      <div><strong>${trackText(c.name)}${s.reversed ? `<i>${tr('反')}</i>` : ''}</strong>
      <small>${score ?? `${weatherNames[s.weather]} · ${timeNames[s.time]} · ${(c.length / 1000).toFixed(2)} km`}</small></div>
    </div>`
    })
    .join('')
  const competitors = team.lineUp
    .slice(0, humanCount(mode))
    .map((model, i) => `P${i + 1}　${vehicles[model].short}`)
    .join('　/　')
  const scores = next
    ? championshipTable(team)
        .filter((x) => x.id < humanCount(mode))
        .map((x) => `P${x.id + 1}　${x.points} ${tr('分')}`)
        .join('　·　')
    : ''
  return `<button class="close" type="button" data-cmd="close" aria-label="${pick('关闭', 'Close')}">${icon('close')}</button>
   <div class="cup-hub">
    <header>${title(tr('巅峰杯赛'))}
      <div class="cup-select">
        <div class="cup-mode" role="group" aria-label="${tr('杯赛人数')}">
        <button type="button" id="cup-solo" data-players="solo" aria-pressed="${mode === 'solo'}">${tr('单人')}</button>
        <button type="button" id="cup-duel" data-players="duel" aria-pressed="${mode === 'duel'}">${tr('双人')}</button>
        </div>
        <select id="cup-level" aria-label="${tr('杯赛 AI 难度')}">${Object.entries(difficulties)
          .map(
            ([k, name]) =>
              `<option value="${k}" ${k === difficulty ? 'selected' : ''}>${name} AI</option>`,
          )
          .join('')}</select>
      </div>
    </header>
    <div class="cup-cards" role="group" aria-label="${tr('选择杯赛')}">${cards}</div>
    <div class="cup-sub"><b>${calendar[id].sub}</b><span>${tr('3 站 · 每站 1 圈 · 6 辆车')}</span></div>
    <div class="cup-stages">${stages}</div>
    <div class="cup-rules">
      <strong>${competitors}</strong>
      <span>${scores || tr('每站按名次获 10、7、5、3、2、1 分')}</span>
    </div>
    <footer><small>${!book.saved ? tr('浏览器限制存储，进度仅在本次打开时保留。') : pending ? tr('保留参赛车型，调校可以在车库更改。') : tr('沿用车库选车与调校，每站结束自动保存积分。')}</small>
      ${pending ? secondary('cup-confirm', tr('重开本杯')) : ''}
      ${primary('cup-enter', pending ? (english ? `Resume round ${next + 1}` : `继续第 ${next + 1} 站`) : current ? tr('再战本杯') : tr('开始杯赛'))}
    </footer>
   </div>`
}

export function cupResult(cup: Championship, race: Race, saved: boolean) {
  const final = finished(cup)
  const table = championshipTable(cup)
  const humans = humanCount(cup.mode)
  const top = table.findIndex((row) => row.id < humans)
  const round = cup.rounds.length
  const label = final
    ? top === 0
      ? `${driverLabel(cup.mode, table[0].id)} ${pick('夺得总冠军', 'wins the cup!')}`
      : `${calendar[cup.id].title}${pick('完赛', ' complete')}`
    : english
      ? `Round ${round} complete`
      : `第 ${round} 站完赛`
  const rows = table
    .map(({ id, model, points, positions }, rank) => {
      const car = race.cars[id]
      const lap = car.finish === null ? tr('未完赛') : formatTime(car.finish)
      return `<tr class="${id < humans ? 'human' : ''}" style="--driver:${teams[id].color}">
      <td>${rank + 1}</td><th><b>${driverLabel(cup.mode, id)}</b><span>${vehicles[model].short}</span></th>
      <td>${lap}<span class="round-gap">${resultGap(race, car)}</span></td>${calendar[cup.id].stages.map((_, i) => `<td>${positions[i] === undefined ? '—' : `+${awards[positions[i]]}`}</td>`).join('')}
      <td>${points}</td>
    </tr>`
    })
    .join('')
  const next = calendar[cup.id].stages[round]
  const hint = final
    ? cup.best
        .map((rank, i) => `P${i + 1} ${english ? `Best P${rank}` : `历届最佳第 ${rank} 名`}`)
        .join('　·　')
    : `${tr('下一站')}　${trackText(circuitFor(next.route).name)}${next.reversed ? ` ${tr('· 反向')}` : ''}　${weatherNames[next.weather]} · ${timeNames[next.time]}`
  return `<div class="cup-score">${finishStatus(race)}<header>${title(label)}
    ${saved ? `<span>${icon('check')} ${tr('已保存到本机')}</span>` : ''}</header>
    <div class="cup-caption">${seriesLabel(cup)}　/　${trackText(race.circuit.name)}${race.circuit.reversed ? ` ${tr('· 反向')}` : ''}</div>
    <table aria-label="${tr('杯赛积分榜')}"><thead><tr><th>${tr('总排')}</th><th>${tr('车手')}</th><th>${tr('本站用时')}</th><th>${tr('第1站')}</th><th>${tr('第2站')}</th><th>${tr('第3站')}</th><th>${tr('总分')}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p>${hint}</p>
    <small>${saved ? tr('未冲线按距离排名。同分先比冠军数，再比较其他名次和末站排名。') : tr('浏览器未能写入进度，请在当前页面继续。')}</small>
    <footer>${secondary('grid', tr('返回发车区'))}${final ? primary('cup-home', tr('查看杯赛'), 'trophy') : primary('cup-next', tr('下一站'))}</footer>
  </div>`
}
