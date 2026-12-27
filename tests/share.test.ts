import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { timeNames, weatherNames } from '../src/game/setup.ts'
import { readShare, sharedGrid, shareLink } from '../src/game/share.ts'
import { defaults, difficulties, type Rules } from '../src/game/vehicles.ts'

function draft(changes: Record<string, string> = {}) {
  const data = new FormData()
  const fields = {
    layout: '0',
    direction: 'reverse',
    weather: 'showers',
    time: 'dusk',
    laps: '5',
    opponents: '3',
    difficulty: 'hard',
    ...changes,
  }
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}
function selection(mode: Rules['mode'], changes: Record<string, string> = {}) {
  const link = shareLink(mode, draft(changes))
  assert.ok(link)
  const selection = readShare(new URL(link).hash)
  assert.ok(selection)
  return selection
}

test('all current circuit names and directions round-trip independently of picker order', () => {
  for (const circuit of circuits) {
    for (const direction of ['forward', 'reverse']) {
      const changes = { layout: String(circuit.index), direction }
      const link = shareLink('solo', draft(changes))
      assert.ok(link?.includes(encodeURIComponent(circuit.name)))
      assert.equal(
        selection('solo', changes).circuit,
        circuitFor(circuit.index, direction === 'reverse'),
      )
    }
  }
})

test('chat clients may decode the track name or change percent escape casing, but only once', () => {
  const circuit = circuits[0]
  const encoded = encodeURIComponent(circuit.name)
  const fragment = (id: string) => `#race/1/${id}/forward/clear/day/trial/1`
  for (const name of [
    circuit.name,
    encoded,
    encoded.replace(/%[A-F0-9]{2}/g, (code) => code.toLowerCase()),
  ])
    assert.equal(readShare(fragment(name))?.circuit, circuit)
  for (const name of ['%', '%A', '%GG', '%E7%BA', encodeURIComponent(encoded), `${encoded}%00`])
    assert.equal(readShare(fragment(name)), undefined)
})

test('weather, time, lap and supported AI options retain the exact selected values', () => {
  for (const weather of Object.keys(weatherNames))
    for (const time of Object.keys(timeNames))
      for (const laps of ['1', '3', '5']) {
        const result = selection('solo', { weather, time, laps })
        assert.deepEqual(result.rules, { weather, time, mode: 'solo', opponents: 3, difficulty: 'hard' })
        assert.equal(result.laps, Number(laps))
      }
  for (const difficulty of Object.keys(difficulties)) {
    for (const count of [1, 3, 5])
      assert.equal(selection('solo', { opponents: String(count), difficulty }).rules.opponents, count)
    for (const count of [2, 4]) {
      const { rules } = selection('duel', { opponents: String(count), difficulty })
      assert.equal(rules.duelOpponents, count)
      assert.equal(rules.difficulty, difficulty)
    }
  }
})

test('only allowlisted race choices reach the fixed production URL fragment', () => {
  const link = shareLink(
    'solo',
    draft({
      vehicle: 'amg',
      paint: '#abcd00',
      ghost: 'on',
      guide: 'off',
      manual: 'true',
      pad: 'my-device',
      url: 'https://example.org/',
      nickname: 'driver',
      trace: 'test-record',
    }),
  )
  assert.equal(link, shareLink('solo', draft()))
  assert.equal(
    link,
    `https://maizhibin.github.io/ApexDuel/#race/1/${encodeURIComponent(circuits[0].name)}/reverse/showers/dusk/solo/5/3/hard`,
  )
})

test('a trial imports one lap without overwriting normal races, and inactive AI settings stay local', () => {
  const local = {
    raceLaps: 3,
    rules: { ...defaults, opponents: 1, duelOpponents: 4, difficulty: 'normal' } as Rules,
  }
  const trial = selection('trial')
  assert.equal(trial.laps, 1)
  assert.deepEqual(trial.rules, { mode: 'trial', weather: 'showers', time: 'dusk' })
  const after = sharedGrid(local, trial)
  assert.equal(after.laps, 3)
  assert.deepEqual(after.rules, { ...local.rules, ...trial.rules })
  assert.equal(after.rules.setup, local.rules.setup)
  assert.equal(after.rules.vehicles, local.rules.vehicles)
  const field = sharedGrid(local, selection('duel', { opponents: '0' }))
  assert.equal(field.rules.difficulty, 'normal')
  assert.equal(field.rules.opponents, 1)
  assert.equal(field.rules.duelOpponents, 0)
  const race = sharedGrid(local, selection('solo'))
  assert.equal(race.rules.duelOpponents, 4)
  assert.equal(race.rules.opponents, 3)
  assert.equal(race.rules.difficulty, 'hard')
  assert.equal(race.laps, 5)
  assert.equal(local.rules.opponents, 1)
})

test('reject invalid, truncated, oversized or extended fragments without defaulting to track zero', () => {
  const prefix = `#race/1/${encodeURIComponent(circuits[0].name)}/forward/`
  const good = `${prefix}clear/day/solo/3/1/normal`
  for (const hash of [
    '',
    '#help',
    good.repeat(20),
    good.slice(1),
    good.replace('/1/', '/2/'),
    `${good}/`,
    `${good}?a=1`,
    good.replace(encodeURIComponent(circuits[0].name), '%FF'),
    good.replace('/forward/', '/other/'),
    `${prefix}clear/day/duel/3/0/easy`,
    `${prefix}clear/day/duel/3/1/hard`,
    `${prefix}clear/day/trial/1/5/hard`,
    `${prefix}clear/day/trial/3`,
    `${prefix}clear/day/solo/3/5`,
    `${prefix}clear/day/solo/3/0`,
    `${prefix}clear/day/solo/03/3/easy`,
    `${prefix}clear/day/solo/3/1/constructor`,
    `${prefix}clear/__proto__/trial/1`,
    `${prefix}toString/day/trial/1`,
    `${prefix}clear/day/cup/1`,
    `${prefix}clear/day/trial/1#x`,
  ])
    assert.equal(readShare(hash), undefined, hash)
  for (const layout of ['', '00', '-1', 'length', String(circuits.length)])
    assert.equal(shareLink('solo', draft({ layout })), undefined)
})
