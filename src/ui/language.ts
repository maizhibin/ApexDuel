import { changeLanguage, english, language, pick, tr } from '../i18n.ts'
import { el } from './hud.ts'

export function languageControls(fragment: () => string | undefined) {
  document.documentElement.lang = language
  const button = el('language')
  button.textContent = pick('EN', '中文')
  button.title = pick('Switch to English', '切换到简体中文')
  button.lang = pick('en', 'zh-CN')
  button.setAttribute('aria-label', button.title)
  button.onclick = () => changeLanguage(fragment())
  if (!english) return
  document.title = 'Apex Duel · GT Racing'
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (manifest) manifest.href = new URL('manifest-en.webmanifest', document.baseURI).href
  const labels = {
    solo: 'Solo vs AI',
    duel: 'Split Screen',
    trial: 'Time Trial',
    cup: 'Cups',
    setup: 'Track and laps',
    pause: 'Pause',
    trailer: 'Watch trailer',
    guide: tr('最佳路线引导线'),
    inputs: tr('操控设置'),
    help: tr('操作说明'),
    sound: tr('关闭声音'),
    fullscreen: tr('进入全屏'),
    track: 'Split-screen racing, P1 on the left and P2 on the right',
    start: tr('开始比赛'),
  }
  for (const [id, label] of Object.entries(labels)) {
    const node = el(id)
    node.setAttribute('aria-label', label)
    if (node.title) node.title = label
  }
  document.querySelector('.modes')?.setAttribute('aria-label', 'Race mode')
  document.querySelector('nav')?.setAttribute('aria-label', 'Race controls')
  el('pause').title = 'Pause (Esc)'
  el('trailer').title = 'Apex Duel · Nordschleife trailer · 60 s · English subtitles'
  const trailer = el('trailer').querySelector('span')
  if (trailer) trailer.innerHTML = '<b>Watch </b>Trailer'
  el('inputs').title = tr('操控设置 · 手柄、键盘与触控')
  el('save-warning').textContent = 'Settings could not be saved. Reloading may lose changes.'
  const loading = el('loading').querySelector('span')
  if (loading) loading.textContent = 'Loading track'
}
