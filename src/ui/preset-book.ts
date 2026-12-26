import type { Player } from '../game/race.ts'
import type { Setup } from '../game/setup.ts'
import { type Model, vehicles } from '../game/vehicles.ts'
import { readSetup } from './tuning.ts'

export type Preset = { vehicle: Model; setup: Setup }
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function key(player: Player, slot: number) {
  if ((player === 0 || player === 1) && Number.isInteger(slot) && slot >= 0 && slot < 3)
    return `apex.preset.v1.${player}.${slot}`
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
  // One key per seat and slot. Read through to other tabs, except when a
  // failed write or deletion must shadow the older copy on disk in this tab.
  const cache = new Map<string, Preset | undefined>()
  const pending = new Set<string>()
  function write(id: string, value?: Preset) {
    cache.set(id, value)
    try {
      const target = storage()
      // A denied read can make an occupied slot look empty in the garage.
      // In that case do not overwrite the unreadable copy.
      target.getItem(id)
      if (value) target.setItem(id, JSON.stringify(value))
      else target.removeItem(id)
      pending.delete(id)
      return true
    } catch {
      pending.add(id)
      return false
    }
  }
  return {
    get(player: Player, slot: number): Preset | undefined {
      const id = key(player, slot)
      if (!id) return
      if (!pending.has(id)) {
        try {
          cache.set(id, decode(player, storage().getItem(id)))
        } catch {
          // If read access was revoked, retain the last known copy.
        }
      }
      const value = cache.get(id)
      if (value) return { vehicle: value.vehicle, setup: { ...value.setup } }
    },
    save(player: Player, slot: number, preset: Preset) {
      const id = key(player, slot)
      if (!id) return false
      const value = normalize(player, preset)
      return value ? write(id, value) : false
    },
    remove(player: Player, slot: number) {
      const id = key(player, slot)
      return id ? write(id) : false
    },
    transient(player: Player, slot: number) {
      const id = key(player, slot)
      return id ? pending.has(id) : false
    },
  }
}

export type PresetBook = ReturnType<typeof presetBook>
