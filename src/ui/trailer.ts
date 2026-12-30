import { english, tr } from '../i18n.ts'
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
  const captions =
    !import.meta.env?.APEX_PORTABLE && english
      ? '<track kind="subtitles" src="./trailer/nordschleife.en.vtt" srclang="en" label="English" default>'
      : ''
  return `<section id="cinema">
    <header>
      <h2 id="modal-title">${tr('巅峰对决')}<span>${tr('决战纽北')}</span></h2>
      <button id="film-drive" type="button" data-cmd="film-drive" hidden>${icon('play')}${tr('挑战纽北')}</button>
      <button id="film-format" type="button"></button>
      <button type="button" data-cmd="close" class="close" aria-label="${tr('关闭宣传片')}">${icon('close')}</button>
    </header>
    <video id="film" controls playsinline preload="none" aria-label="${tr('巅峰对决 · 决战纽北宣传片')}">
      ${captions}
    </video>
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
  const drive = el('film-drive')
  const title = el('modal-title')
  let portrait = defaultPortrait()
  film.muted = muted
  // The two edits share the same end card. Offer its QR challenge on the
  // current device too, without putting a button over the video controls.
  film.ontimeupdate = () => {
    drive.hidden = film.currentTime < 54.4
    title.hidden = !drive.hidden
  }
  film.onerror = () => {
    message.hidden = false
  }
  function play(at: number) {
    const version = portrait ? 'portrait' : 'landscape'
    // WebKit may leave a default subtitle track disabled. Carry a viewer's
    // own choice across source changes once the first edit has loaded.
    const subtitles = film.querySelector('track')?.track
    const mode = film.hasAttribute('src') ? subtitles?.mode : 'showing'
    film.onloadedmetadata = () => {
      if (subtitles && mode) subtitles.mode = mode
    }
    message.hidden = true
    cinema.dataset.format = version
    format.textContent = portrait ? tr('切换横版') : tr('切换竖版')
    film.poster = `./trailer/${version}.jpg?v=nordschleife`
    film.src = `./trailer/${version}.mp4?v=nordschleife`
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
    film.onloadedmetadata = null
    film.ontimeupdate = null
    film.pause()
    film.removeAttribute('src')
    film.load()
    cinema.remove()
  }
}
