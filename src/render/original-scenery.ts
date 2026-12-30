import * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import { classicVenue, mountainScene } from './classic-scenery.ts'
import { fjord } from './fjord.ts'
import { batch, paintTexture, seeded, solid, tile } from './graphics.ts'
import { harbor } from './harbor.ts'
import { canyon, lake } from './highlands.ts'
import type { Surfaces } from './surfaces.ts'

export const district = {
  harbor: { station: 'STARPORT', accent: '#00c9dd', wall: '#105478' },
  canyon: { station: 'RED ROCK', accent: '#fa5520', wall: '#30243a' },
  lake: { station: 'MIRROR LAKE', accent: '#00b88e', wall: '#0a535c' },
  fjord: { station: 'AURORA BAY', accent: '#00afc5', wall: '#123b68' },
}

export function circuitColours(circuit: Circuit) {
  return circuit.theme ? district[circuit.theme] : classicVenue(circuit)
}

// Outside these two street edges the concrete gives way to open water.
export const quay = { x: -42, z: -944 }
export type OpenSite = (x: number, z: number, radius: number) => boolean

function ripples() {
  return tile(
    paintTexture(512, 256, (ctx) => {
      const rand = seeded(28514)
      ctx.fillStyle = '#d2e7ec'
      ctx.fillRect(0, 0, 512, 256)
      for (let i = 0; i < 8500; i++) {
        const x = rand() * 512
        const y = rand() * 256
        const w = 1 + rand() ** 3 * 40
        ctx.fillStyle = rand() < 0.47 ? '#436d8275' : '#ffffff94'
        ctx.fillRect(x, y, w, 0.7 + rand() * 1.5)
        if (x + w > 512) ctx.fillRect(x - 512, y, w, 1)
      }
    }),
  )
}

export function originalScenery(parent: THREE.Group, circuit: Circuit, mat: Surfaces, open: OpenSite) {
  const { theme, reversed } = circuit
  if (!theme) return mountainScene(parent, circuit, mat.base)
  const root = new THREE.Group()
  // All landmarks have a fixed site. The opposite run turns the world
  // around, so both directions see the same ships, mountains and towers.
  if (reversed) root.rotation.y = Math.PI
  root.name = 'original-scenery'
  parent.add(root)
  const fixed = new THREE.Group()
  fixed.name =
    theme === 'canyon' ? 'scenery-rocks' : theme === 'lake' ? 'scenery-bridge' : 'scenery-port'
  root.add(fixed)
  if (theme === 'fjord') return fjord(root, fixed, circuit, mat.base, open, ripples())
  const ground = reversed ? (x: number, z: number) => circuit.groundAt(-x, -z) : circuit.groundAt
  if (theme === 'canyon') return canyon(root, fixed, mat.base, open, ground)

  const water = ripples()
  const b = batch(solid(water))
  function surface(x1: number, x2: number, z1: number, z2: number, shade: string, edge: string) {
    const h = -1.2
    b.quad(
      [x1, h, z1],
      [x1, h, z2],
      [x2, h, z2],
      [x2, h, z1],
      shade,
      undefined,
      0,
      0,
      (z2 - z1) / 62,
      (x2 - x1) / 18,
      edge,
    )
  }
  if (theme === 'harbor') {
    surface(-1040, quay.x, quay.z, 1500, '#184b7b', '#129dba')
    surface(-1040, 1850, -1800, quay.z, '#184b7b', '#228aad')
    harbor(fixed, mat.base, open, quay, ground)
  } else {
    surface(-950, -26, -1590, 1450, '#165579', '#27aec1')
    lake(root, fixed, mat.base, open, ground)
  }
  b.addTo(root)
  return (time: number) => {
    water.offset.x = (time * 0.014) % 1
    water.offset.y = (time * 0.022) % 1
  }
}
