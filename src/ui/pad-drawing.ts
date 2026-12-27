import type { Reading } from '../game/gamepad.ts'
import { tr } from '../i18n.ts'

function face(x: number, y: number, key: string, color: string, index: number) {
  return `<g class="face" transform="translate(${x} ${y})" style="color:${color}" data-key="${index}">
    <circle r="11.5"/><text y="4.5">${key}</text>
  </g>`
}

function stick(x: number, y: number, side: 'steer' | 'look') {
  const steering = side === 'steer'
  return `<g transform="translate(${x} ${y})" ${steering ? '' : 'id="pad-look-stick"'}>
    <circle r="27" fill="#0a0e18" stroke="#434d61" stroke-width="2"/>
    <circle r="23" fill="none" stroke="${steering ? 'var(--yellow)' : '#6eb6ff'}" stroke-width="1.5"/>
    <g id="${steering ? 'pad-thumb' : 'pad-look-thumb'}">
      <circle r="18" fill="url(#rim)" stroke="#090d16" stroke-width="2"/>
      <circle r="14" fill="#202636" stroke="#49566a" stroke-width="1" stroke-dasharray="1 2"/>
      ${steering ? '<path d="M-10 0h20M-6-4l-4 4 4 4M6-4l4 4-4 4" stroke="#ffd31d" stroke-width="1.8" fill="none"/>' : '<text y="4" class="look-label">R3</text>'}
    </g>
  </g>`
}

function trigger(name: string, label: string) {
  return `<div class="pressure ${name}"><b>${label}</b><div><i></i></div><output>0%</output></div>`
}

// Original vector monitor. Only the moving stick, buttons and levels are
// updated while the dialog is open, without replacing any focused controls.
export function padDrawing() {
  return `<div class="pad-live">
    ${trigger('lt', 'LT')}
    <div class="device-picture">
      <svg viewBox="0 0 318 188" aria-hidden="true">
        <defs>
          <linearGradient id="shell" x2=".28" y2="1">
            <stop stop-color="#414d63"/><stop offset=".38" stop-color="#30394c"/><stop offset="1" stop-color="#171e2f"/>
          </linearGradient>
          <linearGradient id="rim" x2="0" y2="1"><stop stop-color="#67758d"/><stop offset=".55" stop-color="#384358"/><stop offset="1" stop-color="#121725"/></linearGradient>
        </defs>
        <g class="pad-shoulder" transform="translate(0 -5)">
          <path d="M48 28L55 15Q70 4 101 9L108 27" data-key="4"/>
          <path d="M210 27L217 9Q248 4 263 15L270 28" data-key="5"/>
          <text x="79" y="20">LB</text><text x="239" y="20">RB</text>
        </g>
        <path fill="url(#shell)" stroke="#62718a" stroke-width="1.8" d="M29 58Q44 14 102 20Q159 26 216 20Q274 14 289 58Q306 100 312 148C315 179 288 195 267 170L238 133Q231 125 222 125H96Q87 125 80 133L51 170C30 195 3 179 6 148Q12 100 29 58Z"/>
        <path fill="#101623" opacity=".4" d="M11 143Q27 106 50 102L75 136 49 168Q12 197 11 143ZM307 143Q291 106 268 102L243 136 269 168Q306 197 307 143Z"/>
        <path fill="none" stroke="#151c29" stroke-width="2" d="M103 23Q112 50 159 50T215 23"/>
        ${stick(71, 65, 'steer')}${stick(194, 100, 'look')}
        <g transform="translate(121 98)" fill="#111725" stroke="#4e5b71">
          <circle r="25"/>
          <path d="M-7-6v-14H7v14L0 0Z" data-key="12"/><path d="M-7 6v14H7V6L0 0Z" data-key="13"/>
          <path d="M-6-7h-14V7h14L0 0Z" data-key="14"/><path d="M6-7h14V7H6L0 0Z" data-key="15"/>
        </g>
        <g fill="#111722" stroke="#59657b"><circle cx="137" cy="62" r="9" data-key="8"/><circle cx="181" cy="62" r="9" data-key="9"/></g>
        <path d="M177 59h8m-8 3h8m-8 3h8M133 60h6v5h-6zM135 58h6v5" fill="none" stroke="#c2ccdc" stroke-width="1.3"/>
        ${face(246, 85, 'A', '#7fe790', 0)}${face(267, 64, 'B', '#ff7275', 1)}
        ${face(225, 64, 'X', '#6eb6ff', 2)}${face(246, 43, 'Y', '#ffdc57', 3)}
      </svg>
      <div class="steer-track"><i></i></div><output id="pad-angle">${tr('转向 0%')}</output>
    </div>
    ${trigger('rt', 'RT')}
  </div>`
}

export function animatePad(root: HTMLElement) {
  const get = (selector: string) => root.querySelector(selector) as HTMLElement
  const thumb = get('#pad-thumb')
  const look = get('#pad-look-stick')
  const lookThumb = get('#pad-look-thumb')
  const needle = get('.steer-track i')
  const legend = get('#pad-angle')
  const keys = [...root.querySelectorAll<SVGElement>('[data-key]')]
  const brake = get('.lt i'),
    gas = get('.rt i')
  let previous = ''
  return (state?: Reading) => {
    if (!state) return
    const x = Math.round(state.axis * 100)
    const left = Math.round(state.brake * 100)
    const right = Math.round(state.gas * 100)
    const lookX = Math.round(state.lookX * 100)
    const lookY = Math.round(state.lookY * 100)
    const value = `${x} ${left} ${right} ${state.held} ${lookX} ${lookY} ${state.rear}`
    if (previous === value) return
    previous = value
    thumb.setAttribute('transform', `translate(${state.stick * 12},0)`)
    const radius = Math.max(1, Math.hypot(state.lookX, state.lookY))
    lookThumb.setAttribute(
      'transform',
      `translate(${(state.lookX * 9) / radius},${(state.lookY * 9) / radius})`,
    )
    look.classList.toggle('pushed', state.rear)
    needle.style.left = `${50 + x / 2}%`
    legend.textContent = `${tr('转向')} ${x === 0 ? '' : x < 0 ? tr('左') : tr('右')}${Math.abs(x)}%`
    brake.style.transform = `scaleY(${state.brake})`
    gas.style.transform = `scaleY(${state.gas})`
    get('.lt output').textContent = `${left}%`
    get('.rt output').textContent = `${right}%`
    for (const key of keys)
      key.classList.toggle('pushed', !!(state.held & (1 << Number(key.dataset.key))))
  }
}
