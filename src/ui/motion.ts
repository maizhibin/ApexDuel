const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export const menuMotion = () => !reduced.matches && !document.body.hasAttribute('data-key-nav')

// A slanted cut for the occasional guide step. Rapid choices (including
// racing-line colour changes) simply blend in place.
function cut(back: boolean) {
  const left = '0 0, -16% 100%'
  const right = '116% 0, 100% 100%'
  const edge = back ? '116%' : '-16%'
  return (back ? [left, right] : [right, left]).map((side) => ({
    clipPath: `polygon(${edge} 0, ${side}, ${edge} 100%)`,
  }))
}

// Only the outgoing still moves. The controls and focus are current immediately.
export function changeScene(art: HTMLElement, scene: string, step?: 'forward' | 'back') {
  if (art.dataset.scene === scene) return
  art.parentElement?.querySelector('.scene-out')?.remove()
  if (art.dataset.scene && menuMotion()) {
    const easing = getComputedStyle(art).getPropertyValue('--ease-out').trim()
    const previous = art.cloneNode(false) as HTMLElement
    previous.removeAttribute('id')
    previous.classList.add('scene-out')
    art.after(previous)
    const timing = { duration: step ? 250 : 150, easing }
    const frames = step ? cut(step === 'back') : [{ opacity: 1 }, { opacity: 0 }]
    const exit = previous.animate(frames, timing)
    exit.onfinish = exit.oncancel = () => previous.remove()
  }
  art.dataset.scene = scene
}
