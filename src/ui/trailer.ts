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
      <select id="film-quality" aria-label="${tr('视频画质')}">
        <option value="hd">${tr('高清')}</option>
        <option value="lite">${tr('流畅')}</option>
      </select>
      <button id="film-format" type="button"></button>
      <button type="button" data-cmd="close" class="close" aria-label="${tr('关闭宣传片')}">${icon('close')}</button>
    </header>
    <video id="film" controls playsinline preload="none" aria-label="${tr('巅峰对决 · 决战纽北宣传片')}">
      ${captions}
    </video>
    <div id="film-buffer" role="status" hidden>${tr('缓冲中')}<progress id="film-progress" aria-label="${tr('缓冲中')}"></progress></div>
    <div id="film-error" role="status" hidden>${tr('宣传片加载失败')}<button id="film-retry" type="button">${tr('重新播放')}</button></div>
  </section>`
}

// Start both qualities in the native player so it can decode the first frames
// before the rest of the movie arrives.
export function playTrailer(muted: boolean) {
  const film = el<HTMLVideoElement>('film')
  const format = el<HTMLButtonElement>('film-format')
  const quality = el<HTMLSelectElement>('film-quality')
  const buffer = el('film-buffer')
  const progress = el<HTMLProgressElement>('film-progress')
  const subtitles = film.querySelector('track')?.track
  const message = el('film-error')
  const cinema = el('cinema')
  const drive = el('film-drive')
  const title = el('modal-title')
  let portrait = defaultPortrait()
  let automatic = true
  let position = 0
  let mode: TextTrackMode = 'showing'
  let timer: number | undefined
  let download: XMLHttpRequest | undefined
  let localSource: string | undefined
  film.muted = muted
  // The two edits share the same end card. Offer its QR challenge on the
  // current device too, without putting a button over the video controls.
  function updateCard() {
    if (film.readyState) position = film.currentTime
    drive.hidden = position < 54.4
    title.hidden = !drive.hidden
  }
  function ready() {
    window.clearTimeout(timer)
    timer = undefined
    buffer.hidden = true
  }
  function recover() {
    ready()
    if (automatic && quality.value === 'hd') {
      quality.value = 'lite'
      play()
    } else if (quality.value === 'lite' && film.hasAttribute('src') && !localSource) {
      // A proxy can fail range requests yet serve a single ordinary GET.
      play(true)
    } else message.hidden = false
  }
  function waiting() {
    if (film.paused || timer !== undefined || localSource || download) return
    if (film.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return ready()
    buffer.hidden = false
    if (quality.value !== 'hd' || !automatic) return
    const delay = film.readyState ? 3500 : 6000
    timer = window.setTimeout(() => {
      if (film.paused || film.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) ready()
      else recover()
    }, delay)
  }
  function release() {
    ready()
    download?.abort()
    download = undefined
    if (localSource) URL.revokeObjectURL(localSource)
    localSource = undefined
    film.pause()
    film.removeAttribute('src')
    film.load()
  }
  function start(url: string) {
    film.src = url
    if (position > 0) film.currentTime = position
    // A browser can require another tap after a delayed download.
    void film.play().catch(() => {
      if (film.paused && film.getAttribute('src') === url) ready()
    })
  }
  function play(wholeFile = false) {
    if (film.readyState && subtitles) mode = subtitles.mode
    if (film.ended) position = 0
    else if (film.readyState) position = film.currentTime
    release()
    updateCard()
    const version = portrait ? 'portrait' : 'landscape'
    message.hidden = true
    progress.removeAttribute('value')
    cinema.dataset.format = version
    format.textContent = portrait ? tr('切换横版') : tr('切换竖版')
    film.poster = `./trailer/${version}.jpg?v=nordschleife`
    cinema.style.setProperty('--film-poster', `url("${film.poster}")`)
    if (quality.value === 'hd') return start(`./trailer/${version}.mp4?v=nordschleife`)
    const lite = `./trailer/${version}-lite.mp4?v=stream`
    if (!wholeFile) return start(lite)

    buffer.hidden = false
    const request = new XMLHttpRequest()
    download = request
    request.open('GET', lite)
    request.responseType = 'blob'
    request.timeout = 120000
    request.onprogress = (event) => {
      if (event.lengthComputable) progress.value = event.loaded / event.total
    }
    request.onload = () => {
      download = undefined
      if (request.status !== 200 || !request.response?.size) return recover()
      ready()
      localSource = URL.createObjectURL(request.response)
      start(localSource)
    }
    request.onerror = request.ontimeout = recover
    request.send()
  }
  // WebKit may leave a default subtitle track disabled. Keep the viewer's
  // own choice when switching sources.
  film.onloadedmetadata = () => {
    if (subtitles) subtitles.mode = mode
  }
  film.ontimeupdate = updateCard
  film.onplay = film.onwaiting = waiting
  function stopWaiting() {
    if (!download) ready()
  }
  film.oncanplay = film.onplaying = film.onpause = stopWaiting
  film.onerror = recover
  quality.onchange = () => {
    automatic = false
    play()
  }
  format.onclick = () => {
    portrait = !portrait
    play()
  }
  el<HTMLButtonElement>('film-retry').onclick = () => play()
  play()
  return () => {
    film.onerror = null
    film.onloadedmetadata = null
    film.ontimeupdate = null
    film.onplay = film.onwaiting = film.onplaying = film.onpause = film.oncanplay = null
    release()
    cinema.remove()
  }
}
