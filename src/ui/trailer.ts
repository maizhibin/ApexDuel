import { tr } from '../i18n.ts'
import { el } from './hud.ts'
import { icon } from './icons.ts'

function defaultPortrait() {
  const { userAgent, maxTouchPoints, platform } = navigator
  const tablet =
    /iPad|Tablet/i.test(userAgent) ||
    (platform === 'MacIntel' && maxTouchPoints > 1) ||
    (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent))
  if (tablet) return matchMedia('(orientation: portrait)').matches
  if (/iPhone|iPod|Android.+Mobile|Windows Phone/i.test(userAgent)) return true
  return (
    maxTouchPoints > 0 &&
    matchMedia('(pointer: coarse)').matches &&
    Math.min(screen.width, screen.height) < 600
  )
}

export function trailerPanel() {
  return `<section id="cinema">
    <header>
      <h2 id="modal-title">${tr('巅峰对决')}<span>${tr('首发宣传片')}</span></h2>
      <button id="film-format" type="button"></button>
      <button type="button" data-cmd="close" class="close" aria-label="${tr('关闭宣传片')}">${icon('close')}</button>
    </header>
    <video id="film" controls playsinline preload="none" aria-label="${tr('巅峰对决首发宣传片')}"></video>
    <div id="film-error" role="status" hidden>${tr('宣传片加载失败')}<button id="film-retry" type="button">${tr('重新播放')}</button></div>
  </section>`
}

// Assign only the selected URL, and only inside the user's play gesture. iOS
// can start inline playback immediately without fetching the other edit.
export function playTrailer(muted: boolean) {
  const film = el<HTMLVideoElement>('film')
  const format = el<HTMLButtonElement>('film-format')
  const message = el('film-error')
  const cinema = el('cinema')
  let portrait = defaultPortrait()
  film.muted = muted
  film.onerror = () => {
    message.hidden = false
  }
  function play(at: number) {
    const version = portrait ? 'portrait' : 'landscape'
    message.hidden = true
    cinema.dataset.format = version
    format.textContent = portrait ? tr('切换横版') : tr('切换竖版')
    film.poster = `./trailer/${version}.jpg`
    film.src = `./trailer/${version}.mp4`
    if (at > 0) film.currentTime = at
    // If browser media policies block play(), the native controls remain.
    void film.play().catch(() => {})
  }
  format.onclick = () => {
    portrait = !portrait
    play(film.ended ? 0 : film.currentTime)
  }
  el<HTMLButtonElement>('film-retry').onclick = () => play(0)
  play(0)
  return () => {
    film.onerror = null
    film.pause()
    film.removeAttribute('src')
    film.load()
    cinema.remove()
  }
}
