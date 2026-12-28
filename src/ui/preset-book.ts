import type { Player } from '../game/race.ts'
import type { Setup } from '../game/setup.ts'
import { type Model, vehicles } from '../game/vehicles.ts'
import { readSetup } from './tuning.ts'

export type Preset = { vehicle: Model; setup: Setup }
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function key(player: Player, vehicle: Model, slot: number) {
  if (
    (player === 0 || player === 1) &&
    typeof vehicle === 'string' &&
    Object.hasOwn(vehicles, vehicle) &&
    Number.isInteger(slot) &&
    slot >= 0 &&
    slot < 3
  )
    return `apex.preset.v2.${player}.${vehicle}.${slot}`
}

function normalize(player: Player, value: Preset | undefined): Preset | undefined {
  if (!value || typeof value.vehicle !== 'string' || !Object.hasOwn(vehicles, value.vehicle)) return
  const setup = readSetup(player, value.vehicle, value.setup)
  if (setup) return { vehicle: value.vehicle, setup }
}

function decode(player: Player, raw: string | null) {
  if (!raw) return
  try {
    return normalize(player, JSON.parse(raw))
  } catch {
    // Leave the corrupt slot untouched until its owner replaces or removes it.
    return undefined
  }
}

export function presetBook(store?: Store) {
  const storage = () => store ?? localStorage
  // One key per seat, model and slot. Read through to other tabs, except when a
  // failed write or deletion must shadow the older copy on disk in this tab.
  const cache = new Map<string, Preset | undefined>()
  const pending = new Set<string>()
  function legacy(player: Player, vehicle: Model, slot: number) {
    const item = decode(player, storage().getItem(`apex.preset.v1.${player}.${slot}`))
    if (item?.vehicle === vehicle) return item
  }
  function write(player: Player, vehicle: Model, slot: number, value?: Preset) {
    const id = key(player, vehicle, slot)
    if (!id) return false
    cache.set(id, value)
    try {
      const target = storage()
      // A denied read can make an occupied slot look empty in the garage.
      // In that case do not overwrite the unreadable copy.
      target.getItem(id)
      if (value) target.setItem(id, JSON.stringify(value))
      // A tombstone prevents an old preset reappearing after deletion.
      else if (legacy(player, vehicle, slot)) target.setItem(id, 'null')
      else target.removeItem(id)
      pending.delete(id)
      return true
    } catch {
      pending.add(id)
      return false
    }
  }
  return {
    get(player: Player, vehicle: Model, slot: number): Preset | undefined {
      const id = key(player, vehicle, slot)
      if (!id) return
      if (!pending.has(id)) {
        try {
          const raw = storage().getItem(id)
          const item = raw === null ? legacy(player, vehicle, slot) : decode(player, raw)
          cache.set(id, item?.vehicle === vehicle ? item : undefined)
        } catch {
          // If read access was revoked, retain the last known copy.
        }
      }
      const value = cache.get(id)
      if (value) return { vehicle: value.vehicle, setup: { ...value.setup } }
    },
    save(player: Player, slot: number, preset: Preset) {
      const value = normalize(player, preset)
      return value ? write(player, value.vehicle, slot, value) : false
    },
    remove(player: Player, vehicle: Model, slot: number) {
      return write(player, vehicle, slot)
    },
    transient(player: Player, vehicle: Model, slot: number) {
      const id = key(player, vehicle, slot)
      return id ? pending.has(id) : false
    },
  }
}

export type PresetBook = ReturnType<typeof presetBook>
