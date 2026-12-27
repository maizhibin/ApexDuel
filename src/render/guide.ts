import * as THREE from 'three'
import { type Circuit, clamp } from '../game/circuit.ts'
import type { SignalCue } from '../game/city-signals.ts'
import { concreteJoint, crossHeight } from '../game/cross-section.ts'
import type { Car } from '../game/race.ts'
import { racingLine } from '../game/racing-line.ts'

// A single strip in road space. The arrow pitch divides the lap exactly so
// the chevrons stay painted on the asphalt, including across the finish line.
export function addGuide(root: THREE.Group, circuit: Circuit) {
  const line = racingLine(circuit)
  const { path } = line
  const n = path.length
  const reach = 165
  const count = Math.ceil(reach / circuit.step) + 1
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const half = 0.9
  // Extend past the seam so a single contiguous draw covers both laps.
  for (let i = 0; i < n + count; i++) {
    const p = path[i % n]
    const prev = path[(i + n - 1) % n]
    const next = path[(i + 1) % n]
    const dx = next.x - prev.x
    const dz = next.z - prev.z
    const width = half / Math.hypot(dx, dz)
    const road = circuit.samples[i % n]
    // At the lip of a Karussell the straight strip cuts across two slopes.
    // The height of their joint above the chord is the slope change times
    // the two distances to its ends, divided by the strip width.
    let clearance = 0.038
    if (road.apron) {
      const d = p.offset + Math.sign(road.apron) * concreteJoint
      const crown = (Math.abs(road.apron) * (half - d) * (half + d)) / (2 * half)
      clearance = Math.max(clearance, crown + 0.02)
    }
    for (const side of [-1, 1]) {
      const x = -side * dz * width
      const z = side * dx * width
      const height =
        road.height +
        clearance +
        (road.halfWidth
          ? crossHeight(road, p.offset + z * road.tx - x * road.tz) +
            (x * road.tx + z * road.tz) * road.grade
          : 0)
      positions.push(p.x + x, height, p.z + z)
      uvs.push(side, i * circuit.step)
    }
    if (i) {
      const v = 2 * (i - 1)
      indices.push(v, v + 1, v + 2, v + 2, v + 1, v + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  const heat = new THREE.BufferAttribute(new Float32Array(2 * (n + count)), 1)
  heat.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('heat', heat)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      start: { value: 0 },
      end: { value: reach },
      frequency: { value: Math.round(circuit.length / 4.6) / circuit.length },
    },
    vertexShader: `
      uniform float start, frequency;
      attribute float heat;
      varying vec4 line;
      void main() {
        line = vec4(uv.x, uv.y * frequency, uv.y - start, heat);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float end;
      varying vec4 line;
      void main() {
        float x = abs(line.x);
        float distanceAhead = line.z;
        float risk = line.w;
        float phase = line.y + 0.40 * x;
        // At grazing angles replace subpixel arrow gaps with their average.
        float aa = max(0.001, fwidth(phase));
        float gap = abs(fract(phase) - 0.5);
        float arrow = smoothstep(0.115 - aa * 0.5, 0.115 + aa * 0.5, gap);
        arrow = mix(arrow, 0.77, smoothstep(0.22, 0.85, aa));
        float feather = 0.022 + 0.5 * fwidth(x);
        float band = 1.0 - smoothstep(0.68 - feather, 0.68 + feather, x);
        float rim = 1.0 - smoothstep(0.61, 0.98, x);
        float face = 1.0 - smoothstep(0.03, 0.24, gap - 0.115);
        float opacity = mix(0.60, 0.94, smoothstep(0., 0.78, risk));
        float fade = smoothstep(0.5, 4.2, distanceAhead) *
                     (1. - smoothstep(98., 165., distanceAhead)) *
                     (1. - smoothstep(end - 4., end, distanceAhead));
        vec3 ink = mix(vec3(0.006, 1., 0.23), vec3(1., 0.78, 0.004), smoothstep(0.03, 0.42, risk));
        ink = mix(ink, vec3(1., 0.012, 0.028), smoothstep(0.55, 0.94, risk));
        ink = mix(ink, vec3(1.), 0.16 * face * (1. - smoothstep(0.09, 0.37, aa)));
        gl_FragColor = vec4(ink, fade * opacity * (0.17 * rim + 0.83 * band * arrow));
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.visible = false
  mesh.renderOrder = 3
  root.add(mesh)

  function show(car: Car, remaining: number, signal?: SignalCue) {
    const { cursor, risk } = line.forCar(car, remaining)
    const first = Math.floor(cursor)
    for (let i = first; i <= first + count; i++) {
      let value = risk(i)
      if (signal) {
        const room = signal.ds - (i - cursor) * circuit.step
        const intensity = clamp((signal.brakeAt + 18 - room) / 18, 0, 1)
        value = Math.max(value, signal.lamp === 'red' ? intensity : intensity * 0.5)
      }
      heat.setX(i * 2, value)
      heat.setX(i * 2 + 1, value)
    }
    heat.clearUpdateRanges()
    heat.addUpdateRange(first * 2, (count + 1) * 2)
    heat.needsUpdate = true
    geometry.setDrawRange(first * 6, count * 6)
    material.uniforms.start.value = cursor * circuit.step
    material.uniforms.end.value = Math.min(reach, remaining, signal?.ds ?? Infinity)
    mesh.visible = true
  }
  return { mesh, show }
}
