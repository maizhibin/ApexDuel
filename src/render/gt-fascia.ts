import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import type { XYZ } from './graphics.ts'
import type { Bumper } from './gt.ts'
import { type GT, patch, type Shell } from './gt-body.ts'
import { attach, lensOptics, type Material, type Paints } from './parts.ts'
import { tube } from './trim.ts'

type Sport = Exclude<GT, 'm4' | 'amg' | 'gt3r' | 'huracan'>
type Point = [number, number]
type Path = Point[]

// Each drawing describes one half of the car. Bumper points use millimetres
// from the centreline and ground. The two projector rails run in UV space,
// in thousandths of the local lamp width and height.
function path(...coords: number[]): Path {
  const points: Path = []
  for (let i = 0; i < coords.length; i += 2) points.push([coords[i] / 1000, coords[i + 1] / 1000])
  return points
}

type Front = {
  grille: Path
  intake: Path
  emblem: [text: string, y: number, width: number]
} & (
  | { lamp: 'round' }
  | {
      lamp?: 'rail'
      // Lower edge in bumper XY, upper edge in bonnet XZ from the nose.
      edge: [number, number, number, number]
      tips: [number, number, number, number]
      seam: number
      guides: Path[]
    }
)

const fronts: Record<Sport, Front> = {
  f296: {
    grille: path(0, 364, 225, 356, 355, 338, 454, 208, 399, 173, 0, 161),
    intake: path(398, 337, 651, 391, 798, 377, 788, 242, 556, 179, 506, 203),
    edge: [0.436, 0.422, 0.823, 0.419],
    tips: [0.545, 0.053, 0.866, 0.161],
    seam: 0.56,
    guides: [path(44, 440, 310, 453, 769, 448, 931, 508, 936, 804), path(174, 191, 565, 205, 741, 208)],
    emblem: ['296', 0.293, 0.124],
  },
  m720: {
    grille: path(0, 315, 142, 333, 348, 297, 445, 173, 321, 194, 0, 203),
    intake: path(411, 299, 545, 393, 726, 403, 772, 314, 682, 183, 546, 207),
    edge: [0.386, 0.349, 0.732, 0.33],
    tips: [0.685, 0.313, 0.932, 0.473],
    seam: 0.305,
    guides: [
      path(33, 330, 88, 501, 245, 648, 559, 733, 790, 733, 925, 605, 909, 437),
      path(178, 313, 403, 336, 750, 434),
    ],
    emblem: ['720S', 0.258, 0.149],
  },
  r8: {
    grille: path(0, 547, 418, 547, 511, 443, 455, 249, 373, 178, 0, 178),
    intake: path(565, 408, 829, 429, 852, 388, 819, 201, 722, 181, 497, 201),
    edge: [0.414, 0.451, 0.858, 0.476],
    tips: [0.499, 0.029, 0.913, 0.19],
    seam: 0.633,
    guides: [path(121, 343, 364, 175, 885, 179, 939, 725), path(141, 743, 872, 661)],
    emblem: ['R8', 0.446, 0.116],
  },
  gtr: {
    grille: path(0, 617, 377, 612, 466, 482, 389, 414, 462, 196, 0, 179),
    intake: path(517, 359, 715, 429, 814, 399, 777, 186, 602, 211),
    edge: [0.449, 0.483, 0.834, 0.551],
    tips: [0.687, 0.35, 0.926, 0.486],
    seam: 0.4,
    guides: [path(68, 211, 253, 186, 789, 228, 923, 374, 951, 945), path(207, 779, 455, 676)],
    emblem: ['NISMO', 0.529, 0.228],
  },
  c8: {
    grille: path(0, 285, 308, 339, 449, 244, 397, 166, 0, 172),
    intake: path(364, 371, 766, 334, 814, 401, 804, 195, 581, 178),
    edge: [0.448, 0.393, 0.817, 0.35],
    tips: [0.764, 0.356, 0.904, 0.463],
    seam: 0.241,
    guides: [path(91, 307, 836, 202, 866, 469, 907, 924), path(55, 525, 319, 535)],
    emblem: ['Z06', 0.231, 0.117],
  },
  vantage: {
    grille: path(0, 529, 403, 528, 615, 506, 748, 448, 775, 383, 677, 283, 626, 194, 0, 178),
    intake: path(752, 314, 828, 383, 839, 247, 724, 188, 684, 193),
    edge: [0.433, 0.522, 0.829, 0.509],
    tips: [0.653, 0.099, 0.877, 0.195],
    seam: 0.353,
    guides: [
      path(76, 467, 164, 269, 515, 191, 832, 233, 931, 457, 941, 738),
      path(121, 547, 325, 671, 573, 727, 856, 721),
    ],
    emblem: ['VANTAGE', 0.399, 0.266],
  },
  mustang: {
    grille: path(0, 684, 447, 678, 525, 617, 447, 432, 0, 411),
    intake: path(529, 461, 836, 454, 918, 384, 851, 207, 603, 231),
    edge: [0.477, 0.505, 0.897, 0.536],
    tips: [0.511, 0.019, 0.933, 0.127],
    seam: 0.75,
    guides: [
      path(103, 699, 264, 555, 498, 578, 894, 589),
      ...[0, 146, 292].map((x) => path(451 + x, 144, 530 + x, 539)),
    ],
    emblem: ['GT', 0.574, 0.144],
  },
  rcf: {
    grille: path(0, 609, 423, 626, 315, 482, 292, 441, 496, 182, 243, 163, 0, 162),
    intake: path(507, 433, 739, 464, 828, 413, 782, 201, 583, 187),
    edge: [0.376, 0.521, 0.819, 0.535],
    tips: [0.532, 0.081, 0.911, 0.258],
    seam: 0.524,
    guides: [
      path(118, 130, 297, 167, 855, 326, 958, 616),
      ...[0, 178, 356].map((x) => path(207 + x, 654, 287 + x, 483, 376 + x, 596)),
    ],
    emblem: ['RC F', 0.515, 0.183],
  },
  lyra: {
    grille: path(0, 459, 225, 451, 305, 423, 347, 366, 337, 265, 236, 198, 0, 184),
    intake: path(405, 305, 776, 346, 802, 303, 753, 214, 552, 191, 395, 209),
    lamp: 'round',
    emblem: ['APEX', 0.346, 0.188],
  },
  vela: {
    grille: path(0, 242, 209, 319, 379, 257, 486, 169, 254, 171, 0, 206),
    intake: path(396, 294, 647, 352, 846, 251, 799, 176, 677, 195, 559, 176),
    edge: [0.209, 0.35, 0.851, 0.272],
    tips: [0.611, 0.064, 0.875, 0.512],
    seam: 0.474,
    guides: [
      path(46, 139, 247, 226, 531, 302, 883, 936),
      path(455, 277, 588, 316, 876, 123, 907, 439, 844, 755),
      path(702, 382, 793, 651),
    ],
    emblem: ['APEX', 0.367, 0.142],
  },
}

export function hasFascia(model: GT): model is Sport {
  return model in fronts
}

// Fit the 911's four LED cells to the crest of each front wing. An oval
// cut from a flat plane would float above the rolled edges of the fender.
export function roundHeadlamp(
  g: THREE.Group,
  m: Paints,
  base: Shell,
  s: number,
  light: Material,
  housing: Material,
  glass: Material,
) {
  const lens = (a: number, b: number, lift: number): XYZ => {
    const x = s * (0.717 + 0.141 * a + 0.033 * b)
    const z = base.z0 + 0.261 + 0.186 * b
    const y = base.deck(x, z) + lift + 0.027 * (1 - a * a - b * b)
    return base.corner(x, y, z)
  }
  const ring = (material: Material, r0: number, r1: number, d0: number, d1: number) => {
    patch(
      g,
      material,
      36,
      r1 - r0 > 0.5 ? 6 : 1,
      (u, v) => {
        const theta = 2 * Math.PI * u
        const r = mix(r0, r1, v)
        return lens(r * Math.cos(theta), r * Math.sin(theta), mix(d0, d1, v))
      },
      s > 0,
    )
  }
  ring(housing, 0, 0.99, 0.006, 0.005)
  ring(glass, 0, 0.975, 0.029, 0.014)
  ring(m.carbon, 0.942, 0.986, 0.013, 0.016)
  ring(m.black, 0.986, 1.028, 0.016, 0)
  for (const dx of [-1, 1])
    for (const dy of [-1, 1]) {
      for (const [d, scale, material] of [
        [0.013, 1, m.metal],
        [0.017, 0.85, m.black],
        [0.021, 0.7, light],
      ] as const) {
        patch(
          g,
          material,
          4,
          3,
          (u, v) => {
            const x = u * 2 - 1,
              y = v * 2 - 1
            return lens(
              dx * 0.36 + 0.258 * scale * x * (1 - 0.18 * y ** 4),
              dy * 0.332 + 0.212 * scale * y * (1 - 0.16 * x ** 4),
              d,
            )
          },
          s < 0,
        )
      }
    }
  return lens(0, 0, 0.035)
}

export function headlamp(
  g: THREE.Group,
  m: Paints,
  model: Sport,
  bumper: Bumper,
  base: Shell,
  mesh: Material,
  light: Material,
  housing: Material,
  glass: Material,
  s: number,
): XYZ {
  const { line, label, face, z } = bumper
  const front = fronts[model]
  const { grille, intake, emblem } = front
  const stroke = (mat: Material, points: Path, width = 0.016) => line(mat, points, width, 0.034, s)
  bumper.inlet(mesh, grille, s)
  bumper.inlet(mesh, intake, s)
  stroke(model === 'rcf' ? m.metal : model === 'vantage' ? m.accent : m.carbon, grille, 0.023)
  stroke(m.carbon, [...intake, intake[0]])
  if (s === 1) label(emblem[0], 0, emblem[1], emblem[2], 0.062, 0.043)

  if (front.lamp === 'round') {
    // Lyra's projector rings wrap over the fenders. Following the stamped
    // face keeps both recessed lamps visible from shallow side angles.
    stroke(m.metal, grille, 0.012)
    for (let i = 0; i < 4; i++) {
      const x = 61 + 65 * i
      stroke(m.carbon, path(x, 205 + 7 * i, x - 30, 440 - 5 * i), 0.017)
    }
    stroke(m.accent, path(396, 211, 553, 193, 757, 214), 0.019)
    for (const [x, y, r] of [
      [0.458, 0.432, 0.085],
      [0.689, 0.488, 0.132],
    ]) {
      const ring = (mat: Material, from: number, to: number, depth: number, lip: number) =>
        patch(
          g,
          mat,
          32,
          2,
          (u, v) => {
            const a = u * Math.PI * 2
            const radius = r * mix(from, to, v)
            return face(
              s * (x + 1.054 * radius * Math.cos(a)),
              y + radius * Math.sin(a),
              mix(depth, lip, v),
            )
          },
          s > 0,
        )
      ring(housing, 0.89, 1.085, 0.041, 0.006)
      ring(m.metal, 0.843, 0.913, 0.045, 0.041)
      ring(m.black, 0.005, 0.86, 0.044, 0.041)
      ring(light, 0.631, 0.745, 0.052, 0.048)
      ring(m.metal, 0.328, 0.44, 0.068, 0.048)
      ring(m.glass, 0.004, 0.332, 0.077, 0.067)
      ring(glass, 0.003, 0.844, 0.08, 0.045)
    }
    return face(s * 0.689, 0.488, 0.084)
  }

  switch (model) {
    case 'vela':
      stroke(m.carbon, path(0, 319, 299, 394, 479, 411), 0.033)
      stroke(light, path(0, 321, 217, 375), 0.011)
      stroke(m.accent, path(288, 166, 501, 163, 646, 335), 0.021)
      stroke(m.carbon, path(658, 341, 764, 203), 0.037)
      break
    case 'mustang':
      bumper.inlet(mesh, path(0, 371, 406, 363, 548, 181, 0, 168), s)
      stroke(m.carbon, path(0, 366, 409, 369, 531, 185), 0.028)
      stroke(m.paint, path(533, 454, 697, 386, 834, 367), 0.035)
      break
    case 'r8':
      for (let j = 0; j < 3; j++) stroke(m.carbon, path(546, 262 + 55 * j, 834, 271 + 55 * j), 0.021)
      stroke(m.black, path(0, 560, 358, 561), 0.021)
      break
    case 'gtr':
      stroke(m.metal, path(414, 613, 305, 453, 0, 447), 0.031)
      stroke(m.carbon, path(0, 396, 409, 398), 0.056)
      stroke(m.accent, path(569, 175, 815, 221, 838, 306))
      break
    case 'rcf':
      stroke(light, path(319, 489, 552, 481, 816, 536), 0.018)
      for (let j = 0; j < 3; j++) stroke(m.carbon, path(625, 238 + 60 * j, 784, 255 + 64 * j), 0.021)
      break
    case 'vantage':
      for (let j = 0; j < 5; j++)
        stroke(m.carbon, path(0, 237 + 56 * j, 633 + 92 * Math.sin(j * 0.67), 237 + 56 * j), 0.011)
      break
    case 'c8':
      stroke(m.accent, path(392, 363, 576, 208, 799, 218), 0.019)
      stroke(m.carbon, path(123, 297, 333, 346, 532, 216), 0.025)
      break
    case 'm720':
      stroke(m.carbon, path(248, 307, 367, 368, 586, 232, 715, 189), 0.045)
      break
    case 'f296':
      stroke(m.black, path(0, 433, 366, 455, 618, 455), 0.026)
      stroke(m.carbon, path(374, 333, 522, 177, 729, 212), 0.029)
      break
  }

  const { edge, tips, seam, guides } = front
  // Bend a continuous lamp from the bumper up over the shoulder. The leading
  // edge, sweep, depth and LED guides have independent profiles for each car.
  const rounded = model === 'm720' || model === 'vantage'
  function lens(u: number, v: number, layer: number): XYZ {
    const edgeX = mix(edge[0], edge[2], u)
    const arc = rounded ? 0.48 * Math.sin(Math.PI * v) : 0
    const x = s * (mix(edgeX, mix(tips[0], tips[2], u), v) + arc * (u - 0.5) * 0.142)
    if (v < seam) {
      const y = mix(mix(edge[1], edge[3], u), base.deck(x, z) + layer, v / seam)
      return face(x, y, layer)
    }
    const t = (v - seam) / (1 - seam)
    const curvature = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2))
    const depth = (mix(tips[1], tips[3], u) + (rounded ? 0.072 : 0.016) * curvature) * t
    // The long Vela lens feathers flush with the fender at its trailing tip.
    const rise = model === 'vela' ? layer * (1 - 0.77 * t * t) : layer
    const [px, py, pz] = base.corner(x, base.deck(x, z + depth) + rise, z + depth)
    return [px, py, pz - layer * (1 - t)]
  }
  patch(g, housing, 20, 18, (u, v) => lens(u, v, 0.006), s < 0)
  patch(g, glass, 20, 18, (u, v) => lens(u, v, 0.029), s < 0)
  // The gasket and LED rails follow the curved lens all the way across the
  // bumper seam. Sampling after the bend avoids straight tubes clipping it.
  for (const edge of [0, 1]) {
    patch(g, m.carbon, 18, 1, (u, v) => lens(u, edge, v * 0.029), s === 2 * edge - 1)
    patch(g, m.carbon, 18, 1, (u, v) => lens(edge, u, v * 0.029), s !== 2 * edge - 1)
  }
  for (const [i, guide] of guides.entries()) {
    const guidePath = new THREE.SplineCurve(guide.map(([u, v]) => new THREE.Vector2(u, v)))
    const steps = guide.length * 4
    tube(
      g,
      light,
      guidePath.getPoints(steps).map(({ x, y }) => lens(x, y, 0.018)),
      i === 0 ? 0.01 : 0.007,
      5,
      steps,
    )
  }
  const focus = model === 'mustang' ? 0.25 : model === 'vela' ? 0.326 : 0.415
  const level = model === 'm720' ? 0.504 : model === 'f296' ? 0.729 : model === 'vantage' ? 0.479 : 0.392
  const radius = model === 'f296' ? 0.021 : model === 'mustang' ? 0.034 : 0.026
  const vector = (u: number, v: number) => new THREE.Vector3(...lens(u, v, 0.017))
  for (const u of model === 'mustang' ? [focus] : [focus, focus + 0.19]) {
    const point = vector(u, level)
    const normal = vector(u, level + 0.012)
      .sub(point)
      .cross(vector(u + 0.012, level).sub(point))
      .normalize()
      .multiplyScalar(s)
    const bezel = attach(g, new THREE.TorusGeometry(radius, 0.004, 5, 18), m.metal, point.toArray())
    const projector = attach(g, new THREE.CircleGeometry(radius, 18), m.glass, point.toArray())
    bezel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    projector.quaternion.copy(bezel.quaternion)
  }
  return lens(focus, level, 0.039)
}

type Rear = {
  vents: Path
  cluster: Path
  rails: Path[]
  pipes: [x: number, y: number, r: number][]
  glow: Point
  plate: number
  endplate: Path
}

export const rears: Record<Sport, Rear> = {
  f296: {
    vents: path(0, 528, 658, 551, 846, 525, 752, 361, 501, 293, 269, 321, 0, 314),
    cluster: path(0, 747, 604, 749, 863, 711, 839, 572, 655, 582, 0, 596),
    rails: [
      path(430, 691, 474, 718, 763, 710, 808, 682, 788, 632, 476, 632, 430, 651, 430, 691),
      path(459, 677, 562, 677, 662, 667),
    ],
    pipes: [[0, 0.426, 0.089]],
    glow: [0.621, 0.669],
    plate: 0.663,
    endplate: path(-269, 96, -172, 137, 182, 132, 233, 65, 196, -42, 29, -47, -64, -113, -189, -79),
  },
  m720: {
    vents: path(0, 588, 618, 593, 796, 618, 786, 399, 629, 268, 422, 328, 0, 355),
    cluster: path(0, 662, 304, 684, 655, 713, 801, 694, 819, 640, 704, 578, 618, 527, 0, 535),
    rails: [path(211, 627, 328, 647, 554, 674, 708, 679, 764, 649, 721, 620, 608, 605)],
    pipes: [[0.406, 0.507, 0.083]],
    glow: [0.568, 0.654],
    plate: 0.437,
    endplate: path(-295, 78, -182, 147, 189, 117, 209, 29, 171, -64, -69, -46, -218, -107),
  },
  r8: {
    vents: path(0, 559, 847, 568, 853, 472, 754, 343, 312, 333, 0, 337),
    cluster: path(264, 732, 853, 732, 851, 589, 378, 585, 299, 617),
    rails: [
      path(338, 691, 796, 688, 804, 618, 406, 615, 338, 691),
      ...[0, 1, 2, 3, 4, 5].map((i) => path(449 + i * 57, 629, 414 + i * 57, 681)),
    ],
    pipes: [[0.605, 0.304, 0.078]],
    glow: [0.649, 0.66],
    plate: 0.445,
    endplate: path(-247, 146, 198, 146, 232, 41, 211, -119, -194, -119, -247, -43),
  },
  gtr: {
    vents: path(385, 489, 756, 506, 881, 424, 785, 249, 404, 258),
    cluster: [],
    rails: [],
    pipes: [
      [0.56, 0.313, 0.063],
      [0.702, 0.313, 0.063],
    ],
    glow: [0.649, 0.703],
    plate: 0.427,
    endplate: path(-275, 112, -145, 168, 237, 149, 217, -141, -102, -139, -239, -88),
  },
  c8: {
    vents: path(367, 449, 502, 533, 796, 529, 882, 606, 839, 299, 651, 253, 544, 329),
    cluster: path(
      184,
      754,
      398,
      716,
      488,
      761,
      807,
      806,
      854,
      735,
      771,
      579,
      533,
      589,
      394,
      552,
      271,
      631,
    ),
    rails: [
      path(243, 719, 415, 681, 493, 616, 387, 598, 301, 658, 243, 719),
      path(483, 709, 773, 754, 795, 727, 733, 640, 576, 636, 483, 709),
      path(536, 701, 745, 733, 719, 694, 585, 664),
    ],
    pipes: [
      [0.073, 0.28, 0.059],
      [0.203, 0.28, 0.059],
    ],
    glow: [0.595, 0.685],
    plate: 0.437,
    endplate: path(-283, 142, 231, 141, 231, -22, 129, -62, -12, -48, -216, -121),
  },
  vantage: {
    vents: path(0, 485, 426, 476, 724, 526, 782, 409, 685, 328, 358, 297, 0, 335),
    cluster: path(0, 718, 298, 717, 578, 753, 804, 776, 805, 674, 628, 617, 339, 604, 0, 603),
    rails: [
      path(0, 680, 198, 678, 367, 682, 563, 703, 728, 735, 779, 731, 740, 689, 612, 658, 399, 649),
    ],
    pipes: [
      [0.52, 0.311, 0.061],
      [0.659, 0.311, 0.061],
    ],
    glow: [0.632, 0.694],
    plate: 0.413,
    endplate: path(-245, 100, -178, 133, 175, 132, 218, 93, 218, -46, 161, -88, -141, -86, -219, -29),
  },
  mustang: {
    vents: path(417, 479, 788, 498, 876, 451, 783, 294, 543, 255, 433, 303),
    cluster: path(0, 803, 809, 831, 889, 795, 837, 551, 599, 519, 0, 545),
    rails: [0, 147, 294].map((x) =>
      path(
        408 + x,
        782,
        400 + x,
        698,
        356 + x,
        594,
        417 + x,
        594,
        461 + x,
        697,
        466 + x,
        782,
        408 + x,
        782,
      ),
    ),
    pipes: [[0.635, 0.296, 0.076]],
    glow: [0.58, 0.69],
    plate: 0.431,
    endplate: path(-272, 159, 234, 159, 198, -97, 104, -149, -176, -152, -236, -113),
  },
  rcf: {
    vents: path(466, 474, 734, 499, 811, 408, 731, 213, 559, 206),
    cluster: path(134, 713, 442, 732, 847, 771, 808, 615, 676, 557, 419, 616, 298, 602),
    rails: [
      path(179, 694, 405, 651, 591, 634, 776, 663, 832, 728),
      path(337, 704, 538, 668, 742, 689, 789, 732),
      path(474, 701, 666, 716, 758, 736),
    ],
    pipes: [
      [0.598, 0.302, 0.054],
      [0.686, 0.387, 0.054],
    ],
    glow: [0.625, 0.667],
    plate: 0.428,
    endplate: path(-244, 142, 199, 137, 222, -26, 94, -113, -122, -85, -217, -33),
  },
  lyra: {
    vents: path(0, 496, 523, 499, 775, 477, 751, 359, 398, 329, 0, 348),
    cluster: path(0, 688, 542, 719, 794, 707, 821, 624, 763, 551, 405, 534, 0, 557),
    rails: [
      path(359, 627, 442, 663, 593, 674, 747, 666, 766, 641, 747, 612, 574, 599, 431, 601, 359, 627),
      path(0, 627, 331, 627),
      path(486, 632, 694, 633),
    ],
    pipes: [[0.678, 0.336, 0.087]],
    glow: [0.595, 0.633],
    plate: 0.423,
    endplate: path(-227, 36, -134, 109, 148, 127, 201, 86, 194, -29, 142, -78, -119, -51),
  },
  vela: {
    vents: path(0, 454, 368, 491, 839, 604, 802, 334, 589, 279, 0, 283),
    cluster: path(0, 641, 417, 677, 859, 757, 799, 608, 507, 491, 601, 583, 0, 496),
    rails: [
      path(0, 568, 522, 644, 803, 715, 763, 635, 548, 520),
      path(193, 558, 632, 632, 708, 653, 565, 576),
    ],
    pipes: [[0.687, 0.442, 0.073]],
    glow: [0.631, 0.652],
    plate: 0.386,
    endplate: path(-311, 127, -231, 159, 227, 104, 163, 14, 191, -69, 64, -49, -139, -132, -178, -7),
  },
}

export function wingEnd(g: THREE.Group, m: Paints, model: Sport, [x, y, z]: XYZ) {
  const outline = rears[model].endplate
  const shape = new THREE.Shape(outline.map(([depth, height]) => new THREE.Vector2(-depth, height)))
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelSegments: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  })
  attach(g, geometry, m.carbon, [x - 0.007, y, z]).rotation.y = Math.PI / 2
  const s = Math.sign(x)
  // Follow the roof of the endplate, stopping before its trailing edge falls away.
  const edge = outline.slice(0, outline[2][1] < 0.075 ? 2 : 3)
  for (const [i, mat] of [m.accent, m.paint].entries()) {
    patch(
      g,
      mat,
      edge.length - 1,
      1,
      (u, v) => {
        const [a, b] = edge[Math.round(u * (edge.length - 1))]
        return [x + s * 0.012, y + b - 0.021 - 0.035 * i - v * (i === 0 ? 0.019 : 0.036), z + 0.8 * a]
      },
      s > 0,
    )
  }
}

export function taillight(
  g: THREE.Group,
  m: Paints,
  model: Sport,
  bumper: Bumper,
  mesh: Material,
  smoked: Material,
  lit: Material,
  s: number,
) {
  const { face, line } = bumper
  const { vents, cluster, rails } = rears[model]
  bumper.inlet(mesh, vents, s, 0.054)
  if (model === 'gtr') {
    // Two separate lens barrels per side, each with its own red halo.
    for (const [x, y, r] of [
      [0.464, 0.696, 0.106],
      [0.733, 0.706, 0.122],
    ]) {
      const center = face(s * x, y, 0.021)
      const casing = attach(g, new THREE.CylinderGeometry(r, r, 0.08, 28), m.black, [
        center[0] - s * x * x * 0.03,
        y,
        center[2] - 0.04,
      ])
      casing.rotation.order = 'YXZ'
      casing.rotation.y = s * x * x * 0.79
      casing.rotation.x = Math.PI / 2
      for (const [mat, radius, depth] of [
        [m.black, r, 0],
        [smoked, r * 0.89, 0.006],
        [m.black, r * 0.475, 0.014],
        [m.rotor, r * 0.242, 0.019],
      ] as const) {
        const lens = attach(g, new THREE.CircleGeometry(radius, 28), mat, [
          center[0],
          y,
          center[2] + depth,
        ])
        lens.rotation.y = s * x * x * 0.79
      }
      const ring = attach(g, new THREE.TorusGeometry(r * 0.721, r * 0.119, 6, 32), lit, [
        center[0],
        y,
        center[2] + 0.015,
      ])
      lensOptics(ring.geometry, (i) => ring.geometry.attributes.normal.getZ(i) > 0.7)
      ring.rotation.y = s * x * x * 0.79
    }
  } else {
    bumper.cluster(m.black, cluster, s)
    for (const [i, rail] of rails.entries()) {
      const width = model === 'mustang' ? 0.025 : i === 0 ? 0.022 : model === 'c8' ? 0.019 : 0.012
      if (i < 2 || model === 'mustang') line(smoked, rail, width * 2.72, 0.021, s)
      if (model === 'm720' || model === 'vantage' || model === 'lyra') {
        const points = rail.map(([x, y]) => face(x * s, y, 0.016))
        tube(g, smoked, points, 0.019, 6, 24)
        const { geometry } = tube(
          g,
          lit,
          points.map(([x, y, z]) => [x, y, z + 0.018]),
          0.011,
          6,
          24,
        )
        lensOptics(geometry, (j) => geometry.attributes.normal.getZ(j) > 0.7)
      } else bumper.rail(lit, rail, width, 0.026, s)
    }
  }
  if (model === 'f296' || model === 'c8' || model === 'mustang')
    for (let i = 0; i < 3; i++) {
      const x = 533 + i * 74
      line(m.carbon, path(x, 363, x + 69, 474), 0.017, 0.043, s)
    }
}
