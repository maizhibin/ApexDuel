import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { messages } from '../src/english.ts'
import { circuits } from '../src/game/circuit.ts'
import { chooseLanguage, trackLabels } from '../src/i18n.ts'

test('explicit language, saved preference, browser language and English fallback apply in order', () => {
  assert.equal(chooseLanguage('en', 'zh-CN', 'zh-Hans'), 'en')
  assert.equal(chooseLanguage('ZH-cn', 'en', 'en-GB'), 'zh-CN')
  assert.equal(chooseLanguage('invalid', 'en', 'zh'), 'en')
  assert.equal(chooseLanguage(null, 'bad', 'zh-Hant-TW'), 'zh-CN')
  assert.equal(chooseLanguage(null, null, 'en-AU'), 'en')
  assert.equal(chooseLanguage(null, null, 'fr-FR'), 'en')
})

test('every circuit identifier, country and difficulty has a nonempty English display name', () => {
  for (const circuit of circuits) {
    for (const key of [circuit.name, circuit.country, circuit.difficulty]) {
      if (key) assert.ok(trackLabels[key]?.trim(), key)
    }
  }
  for (const [key, value] of Object.entries({ ...trackLabels, ...messages })) {
    assert.ok(value.trim(), key)
    assert.doesNotMatch(value, /\p{Script=Han}/u, key)
  }
})

test('both READMEs and every published guide link to the other language', () => {
  const en = readFileSync('README.md', 'utf8')
  const zh = readFileSync('README.zh-CN.md', 'utf8')
  assert.ok(en.includes('[简体中文](README.zh-CN.md)'))
  assert.ok(zh.includes('[English](README.md)'))
  assert.ok(en.includes('/ApexDuel/?lang=en)'))
  assert.ok(zh.includes('/ApexDuel/?lang=zh-CN)'))
  const guides = (dir: string) =>
    readdirSync(dir)
      .filter((file) => file.endsWith('.md'))
      .sort()
  const names = guides('docs')
  assert.deepEqual(guides('docs/en'), names)
  for (const name of names) {
    assert.ok(en.includes(`(docs/en/${name})`), name)
    assert.ok(zh.includes(`(docs/${name})`), name)
    assert.ok(readFileSync(`docs/${name}`, 'utf8').includes(`[English](en/${name})`), name)
    assert.ok(readFileSync(`docs/en/${name}`, 'utf8').includes(`[简体中文](../${name})`), name)
  }
})
