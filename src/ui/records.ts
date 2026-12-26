import type { RecordLap } from '../game/trial.ts'

const storeKey = 'apex.trials.v1'
const ghostKey = 'apex.ghost'
const traceBudget = 1_000_000
type Entry = RecordLap & { key: string }

function valid(entry: Entry) {
  return (
    entry &&
    typeof entry.key === 'string' &&
    entry.key.length < 150 &&
    Number.isFinite(entry.time) &&
    entry.time > 0 &&
    Number.isFinite(entry.speed) &&
    entry.speed >= 0 &&
    entry.speed <= 400 &&
    typeof entry.clean === 'boolean' &&
    Array.isArray(entry.splits) &&
    entry.splits.length === 3 &&
    entry.splits.every((t, i) => Number.isFinite(t) && t > (i ? entry.splits[i - 1] : 0)) &&
    entry.splits[2] === entry.time &&
    (entry.trace === undefined || typeof entry.trace === 'string')
  )
}

// Cache while browsing. An unavailable browser store still permits retries
// against this session's records. Never evict unrelated garage or device data.
export function recordBook(store?: Pick<Storage, 'getItem' | 'setItem'>) {
  // Access window.localStorage lazily because even the getter may throw.
  const storage = () => store ?? localStorage
  let cache: Entry[] | undefined
  let ghost = true
  try {
    ghost = storage().getItem(ghostKey) !== 'off'
  } catch {}
  function load(refresh = false) {
    if (cache && !refresh) return cache
    try {
      const data = JSON.parse(storage().getItem(storeKey) ?? '[]')
      if (Array.isArray(data)) {
        const entries = new Map((cache ?? []).map((row) => [row.key, row]))
        for (const row of data.filter(valid) as Entry[]) {
          const old = entries.get(row.key)
          if (!old || row.time < old.time) entries.set(row.key, row)
        }
        cache = [...entries.values()]
      }
    } catch {}
    cache ??= []
    return cache
  }
  return {
    get visible() {
      return ghost
    },
    show(enabled: boolean) {
      ghost = enabled
      try {
        storage().setItem(ghostKey, enabled ? 'on' : 'off')
      } catch {}
    },
    find(key: string) {
      return load().find((entry) => entry.key === key)
    },
    save(key: string, lap: RecordLap) {
      // Another tab may have finished a faster lap while this one was driving.
      const entries = load(true)
      const old = entries.find((row) => row.key === key)
      if (old && Math.round(old.time * 1000) <= Math.round(lap.time * 1000)) return false
      cache = [{ ...lap, key }, ...entries.filter((row) => row.key !== key)]
      let budget = traceBudget
      for (const row of cache) {
        const size = row.trace?.length ?? 0
        if (size > budget) row.trace = undefined
        else budget -= size
      }
      try {
        storage().setItem(storeKey, JSON.stringify(cache))
        return true
      } catch {
        // When storage is full, preserve times and splits before recordings.
        try {
          storage().setItem(storeKey, JSON.stringify(cache.map((row) => ({ ...row, trace: undefined }))))
          return true
        } catch {
          return false
        }
      }
    },
  }
}
