import { MathUtils, type PerspectiveCamera } from 'three'
import type { Look } from '../game/camera.ts'
import { clamp, type RoadSample } from '../game/circuit.ts'
import type { Car, Race } from '../game/race.ts'
import { directCamera } from './camera-stability.ts'
import { clearTraffic } from './traffic-camera.ts'

// Orbit in the chassis frame. Track distance can be decreasing while
// accelerating, and neither a lap seam nor a complete turn should flip
// the boom. The selected direction also determines grade and crossfall.
export function chaseCamera(
  cam: PerspectiveCamera,
  race: Race,
  car: Car,
  point: RoadSample,
  aspect: number,
  motion: number,
  shake: number,
  look: Look,
  damping = directCamera,
) {
  const closed = car.model !== 'formula'
  const solo = race.humans === 1
  const speed = clamp(Math.abs(car.speed) / 82, 0, 1) * motion
  const focal = clamp(aspect * 1.128, Math.min(0.54, aspect * 1.79), solo ? 1.025 : 0.963)
  cam.aspect = aspect
  cam.fov = MathUtils.radToDeg(2 * Math.atan(0.5 / (focal * (1 - speed * 0.16))))
  cam.updateProjectionMatrix()
  const yaw = car.yaw + (look.rear ? Math.PI : damping.yaw + look.x * 1.95)
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  const blend = clamp(race.elapsed / 1.3, 0, 1)
  const shoulder =
    motion *
    damping.sway *
    Math.min(1, aspect * 1.9) *
    (car.id === 0 ? 1 : -1) *
    (closed ? 0.96 : 0.59) *
    (1 - blend * blend * (3 - 2 * blend))
  const behind = (closed ? 6.73 : 6.43) + speed * 0.78 + (solo ? 0.25 : 0)
  const aim = closed ? 0.61 : 0.43
  const rise = (closed ? 2.61 : 2.29) + 0.42 * speed - aim
  const tilt = look.rear ? 0 : look.y * (look.y < 0 ? 0.15 : 0.42)
  const reach = behind * Math.cos(tilt) - rise * Math.sin(tilt)
  const above = rise * Math.cos(tilt) + behind * Math.sin(tilt)
  const along = -reach * cos - shoulder * sin
  const across = -reach * sin + shoulder * cos
  const bank = point.bank ?? 0
  const ground = point.height + point.grade * along + bank * across
  const x = point.x + point.tx * along - point.tz * across
  const z = point.z + point.tz * along + point.tx * across
  // Lift over the fence on a sideways look close to the edge. A free
  // driver can be well outside the main route on a real side street.
  const edge = car.offset + across
  const outside = car.street ? 0 : Math.abs(edge) - race.circuit.vergeAt(car.distance + along, edge).wall
  const lift = clamp((outside + 0.8) / 3, 0, 1)
  cam.position.set(x, ground + aim + above + 0.068 * shake * damping.sway + lift * 2.6, z)
  cam.lookAt(point.x, point.height + aim, point.z)
  cam.rotateX((closed ? 0.096 : 0.098) + speed * 0.032 + (1 - blend) * 0.019)
  cam.rotateZ(motion * (bank * cos - point.grade * sin) * 0.35 * damping.sway)
  clearTraffic(cam, race, point)
}
