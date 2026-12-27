import { messages } from './english.ts'

export type Language = 'zh-CN' | 'en'
const preference = 'apex.language'

export function supportedLanguage(raw: string | null): Language | undefined {
  if (/^zh(?:-|$)/i.test(raw ?? '')) return 'zh-CN'
  if (/^en(?:-|$)/i.test(raw ?? '')) return 'en'
}

export function chooseLanguage(link: string | null, saved: string | null, browser: string): Language {
  return supportedLanguage(link) ?? supportedLanguage(saved) ?? supportedLanguage(browser) ?? 'en'
}

// Localized constants are initialized once at startup, including in the portable build.
// Tooling that generates driving references runs in Node with the original labels.
function initialLanguage(): Language {
  if (typeof window === 'undefined') return 'zh-CN'
  const link = new URLSearchParams(location.search).get('lang')
  let saved: string | null = null
  try {
    saved = localStorage.getItem(preference)
  } catch {
    // The URL also works in a storage-restricted tab.
  }
  return chooseLanguage(link, saved, navigator.language)
}

export const language = initialLanguage()
export const english = language === 'en'
export const pick = (zh: string, en: string) => (english ? en : zh)
export const tr = (key: keyof typeof messages) => (english ? messages[key] : key)

export function lapCount(count: number) {
  return english ? `${count} ${count === 1 ? 'lap' : 'laps'}` : `${count} 圈`
}

// Route names are also persistent IDs in race links, lap records and garage data.
// Only translate them where the game presents them to a player.
export const trackLabels: Record<string, string> = {
  云峰国际赛道: 'Yunfeng International',
  飞翼高速环道: 'Skywing Speedway',
  银杉挑战赛道: 'Silver Fir Circuit',
  星港滨海赛道: 'Star Harbor',
  赤岩峡谷赛道: 'Red Rock Canyon',
  镜湖山地赛道: 'Mirror Lake',
  极光冰湾赛道: 'Aurora Bay',
  蒙扎国家赛车场: 'Monza',
  银石赛道: 'Silverstone',
  上海国际赛车场: 'Shanghai International',
  红牛环赛道: 'Red Bull Ring',
  纽博格林北环: 'Nürburgring Nordschleife',
  杭州西湖环线: 'Hangzhou · West Lake',
  城市: 'City',
  德国: 'Germany',
  中国: 'China',
  英国: 'UK',
  意大利: 'Italy',
  奥地利: 'Austria',
  入门: 'Easy',
  标准: 'Normal',
  进阶: 'Advanced',
  高速: 'Fast',
  技术: 'Technical',
  山路: 'Mountain',
  山海: 'Coastal',
  挑战: 'Expert',
}
export const trackText = (name: string) => (english ? (trackLabels[name] ?? name) : name)

export function changeLanguage(fragment?: string) {
  const next: Language = english ? 'zh-CN' : 'en'
  try {
    localStorage.setItem(preference, next)
  } catch {
    // The explicit query parameter takes priority even if the preference cannot be saved.
  }
  const url = new URL(location.href)
  url.searchParams.set('lang', next)
  if (fragment) url.hash = fragment
  location.replace(url)
}

export function finishPlace(position: number) {
  return english ? `P${position}` : `第 ${position} 名`
}
