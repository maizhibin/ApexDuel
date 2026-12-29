import type { Model } from '../game/vehicles.ts'

export type Closed = Exclude<Model, 'formula'>
export type Cowl = 'shelf' | 'arch' | 'facet' | 'twin' | 'blade' | 'tub'
export type Duct = 'slot' | 'turbine' | 'hex' | 'round' | 'slit' | 'vertical' | 'hose'
type Panel =
  { panel: 'data' | 'toggles' | 'guard' | 'stack' | 'pods' } | { panel: 'pad'; columns: 3 | 4 | 6 }
export type Rim = 'butterfly' | 'd' | 'horn' | 'bridge' | 'round' | 'wing' | 'display'
type Meter = 'split' | 'dial' | 'wedge' | 'paper' | 'band' | 'twin' | 'race'

type Controls = { rim: Rim; meter: Meter }
type Dashboard = Controls & Panel & { cowl: Cowl; duct: Duct }

// The car, never its player slot or paint scheme, defines the cockpit. These
// are original race layouts sized to keep the road visible in a shared view.
export const layouts: Record<Closed, Dashboard> & { formula: Controls } = {
  m4: { cowl: 'shelf', duct: 'slot', panel: 'data', rim: 'butterfly', meter: 'split' },
  amg: { cowl: 'twin', duct: 'turbine', panel: 'toggles', rim: 'd', meter: 'dial' },
  huracan: { cowl: 'facet', duct: 'hex', panel: 'guard', rim: 'horn', meter: 'wedge' },
  gt3r: { cowl: 'arch', duct: 'round', panel: 'pad', columns: 4, rim: 'bridge', meter: 'paper' },
  formula: { rim: 'display', meter: 'race' },
  f296: { cowl: 'blade', duct: 'round', panel: 'data', rim: 'wing', meter: 'dial' },
  m720: { cowl: 'blade', duct: 'vertical', panel: 'stack', rim: 'butterfly', meter: 'band' },
  r8: { cowl: 'arch', duct: 'slit', panel: 'stack', rim: 'horn', meter: 'split' },
  gtr: { cowl: 'twin', duct: 'vertical', panel: 'data', rim: 'round', meter: 'band' },
  c8: { cowl: 'facet', duct: 'slit', panel: 'stack', rim: 'wing', meter: 'paper' },
  vantage: { cowl: 'arch', duct: 'turbine', panel: 'guard', rim: 'butterfly', meter: 'race' },
  mustang: { cowl: 'shelf', duct: 'round', panel: 'toggles', rim: 'bridge', meter: 'band' },
  rcf: { cowl: 'shelf', duct: 'vertical', panel: 'pad', columns: 3, rim: 'd', meter: 'dial' },
  lyra: { cowl: 'twin', duct: 'turbine', panel: 'guard', rim: 'round', meter: 'twin' },
  vela: { cowl: 'blade', duct: 'slit', panel: 'pad', columns: 6, rim: 'horn', meter: 'wedge' },
  orion: { cowl: 'tub', duct: 'hose', panel: 'stack', rim: 'display', meter: 'split' },
  nova: { cowl: 'tub', duct: 'hex', panel: 'pods', rim: 'wing', meter: 'race' },
}

// Scale the grips and the space around the forearms together in narrow panes.
export function wheelScale(aspect: number) {
  return Math.min(1, aspect / 0.85)
}

// Metres from the driver's eyes. Wheel-mounted screens occupy the space
// between the thumb controls instead of sitting behind them on the column.
export function clusterMount(model: Model) {
  const { meter, rim } = layouts[model]
  if (rim === 'display') return { moving: true, width: 0.137, height: 0.083, y: 0.019, z: 0.018 }
  const wide = meter === 'band' || meter === 'twin' || model === 'vela'
  return {
    moving: false,
    width: wide ? 0.248 : meter === 'paper' ? 0.192 : 0.208,
    height: wide ? 0.101 : 0.111,
    y: model === 'nova' ? -0.161 : wide ? -0.153 : -0.149,
    z: model === 'gt3r' || model === 'm720' ? -0.593 : -0.619,
  }
}
