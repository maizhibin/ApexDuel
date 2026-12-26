import { paintTexture, solid } from './graphics.ts'

type Host = {
  title: string
  colours: readonly string[]
  aspect: number
  vertical?: boolean
  draw?: (ctx: CanvasRenderingContext2D, colours: readonly string[]) => void
}
const hosts: Record<string, Host> = {
  德国: { title: 'NORDSCHLEIFE', colours: ['#000000', '#dd0000', '#ffce00'], aspect: 5 / 3 },
  意大利: { title: 'MONZA', colours: ['#009246', '#ffffff', '#ce2b37'], aspect: 3 / 2, vertical: true },
  英国: { title: 'SILVERSTONE', colours: ['#012169', '#ffffff', '#c8102e'], aspect: 2, draw: unionFlag },
  中国: { title: 'SHANGHAI', colours: ['#de2910', '#ffde00'], aspect: 3 / 2, draw: fiveStars },
  奥地利: { title: 'SPIELBERG', colours: ['#ed2939', '#ffffff', '#ed2939'], aspect: 3 / 2 },
}
export const homeFlag = (country?: string): Host | undefined => (country ? hosts[country] : undefined)

// Construction on a 60 x 30 grid. Clip the red saltire to opposite halves
// of each diagonal so that the wide white border is uppermost at the hoist.
function unionFlag(ctx: CanvasRenderingContext2D, [blue, white, red]: readonly string[]) {
  ctx.scale(10, 10)
  ctx.fillStyle = blue
  ctx.fillRect(0, 0, 60, 30)
  function diagonals(width: number, colour: string) {
    ctx.strokeStyle = colour
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(60, 30)
    ctx.moveTo(0, 30)
    ctx.lineTo(60, 0)
    ctx.stroke()
  }
  diagonals(6, white)
  ctx.save()
  ctx.beginPath()
  for (const [x, y, a, b] of [
    [0, 15, 0, 0],
    [30, 30, 0, 30],
    [60, 15, 60, 30],
    [30, 0, 60, 0],
  ]) {
    ctx.moveTo(30, 15)
    ctx.lineTo(x, y)
    ctx.lineTo(a, b)
    ctx.closePath()
  }
  ctx.clip()
  diagonals(4, red)
  ctx.restore()
  ctx.fillStyle = white
  ctx.fillRect(0, 10, 60, 10)
  ctx.fillRect(25, 0, 10, 30)
  ctx.fillStyle = red
  ctx.fillRect(0, 12, 60, 6)
  ctx.fillRect(27, 0, 6, 30)
}

function fiveStars(ctx: CanvasRenderingContext2D, [red, gold]: readonly string[]) {
  ctx.scale(15, 15)
  ctx.fillStyle = red
  ctx.fillRect(0, 0, 30, 20)
  ctx.fillStyle = gold
  for (const [x, y, r] of [
    [5, 5, 3],
    [10, 2, 1],
    [12, 4, 1],
    [12, 7, 1],
    [10, 9, 1],
  ]) {
    const angle = r === 3 ? -Math.PI / 2 : Math.atan2(5 - y, 5 - x)
    ctx.beginPath()
    for (let j = 0; j < 10; j++) {
      const a = angle + (j * Math.PI) / 5
      const radius = j % 2 === 0 ? r : r * 0.381966
      ctx.lineTo(x + radius * Math.cos(a), y + radius * Math.sin(a))
    }
    ctx.closePath()
    ctx.fill()
  }
}

// A single texture per circuit is shared by the large poles and the small
// hand-held pennants. The visiting teams retain their own racing colours.
export function flagFabric(host: Host) {
  const { aspect, colours } = host
  const w = 300 * aspect
  const texture = paintTexture(w, 300, (ctx) => {
    if (host.draw) host.draw(ctx, colours)
    else
      for (const [i, c] of colours.entries()) {
        ctx.fillStyle = c
        if (host.vertical) ctx.fillRect((i * w) / 3, 0, w / 3, 300)
        else ctx.fillRect(0, i * 100, w, 100)
      }
  })
  return { material: solid(texture), texture, aspect, primary: colours[0] }
}
export type FlagFabric = ReturnType<typeof flagFabric>
