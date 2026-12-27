import { type Mark, quicker, type RecordLap, syncTargets, type Trial } from '../game/trial.ts'

const storeKey = 'apex.trials.v1'
const ghostKey = 'apex.ghost'
const traceBudget = 1_000_000
type Entry = { key: string; lap?: RecordLap; sectors: Mark[] }
type Stored = Partial<RecordLap> & { key: string; sectors?: Mark[] }

function valid(mark: Mark) {
  return (
    mark &&
    Number.isFinite(mark.time) &&
    mark.time > 0 &&
    (mark.trace === undefined || typeof mark.trace === 'string')
  )
}

function parse(row: Stored): Entry | undefined {
  if (!row || typeof row.key !== 'string' || row.key.length >= 150) return
  const { key, sectors, ...data } = row
  const splits = Array.isArray(sectors) && sectors.length <= 3 && sectors.every(valid) ? sectors : []
  const lap = data as RecordLap
  if (
    valid(lap) &&
    Number.isFinite(lap.speed) &&
    lap.speed >= 0 &&
    lap.speed <= 400 &&
    typeof lap.clean === 'boolean' &&
    Array.isArray(lap.splits) &&
    lap.splits.length === 3 &&
    lap.splits.every((t, i) => Number.isFinite(t) && t > (i ? lap.splits[i - 1] : 0)) &&
    lap.splits[2] === lap.time
  )
    return { key, lap, sectors: splits }
  if (splits.length) return { key, sectors: splits }
}

// Tabs may improve different sectors at the same time. Select each record
// independently, without replacing the three actual splits of the best lap.
function merge(current: Entry | undefined, incoming: Entry) {
  const { key, lap, sectors } = incoming
  const faster = lap && quicker(lap, current?.lap)
  const next = current?.sectors.slice() ?? []
  let changed = false
  for (const [i, sector] of sectors.entries()) {
    const previous = next[i]
    const restored = previous?.time === sector.time && !previous.trace && sector.trace
    if (!quicker(sector, previous) && !restored) continue
    changed = true
    next[i] = sector
  }
  if (!changed && !faster) return current
  return { key, lap: faster ? lap : current?.lap, sectors: next }
}

function pack(entries: Entry[], budget: number) {
  function trim<T extends Mark>(record: T) {
    const size = record.trace?.length ?? 0
    if (size > budget) return { ...record, trace: undefined }
    budget -= size
    return record
  }
  return JSON.stringify(
    entries.map(({ key, lap, sectors }) => ({
      key,
      ...(lap ? trim(lap) : {}),
      sectors: sectors.length ? sectors.map(trim) : undefined,
    })),
  )
}

// Keep browsing and in-memory ghosts functional even with storage blocked.
// Old flat lap records still load. A completed sector can stand on its own.
export function recordBook(store?: Pick<Storage, 'getItem' | 'setItem'>) {
  const storage = () => store ?? localStorage
  let cache: Entry[] | undefined
  let ghost = true
  let bySector = false
  try {
    ghost = storage().getItem(ghostKey) !== 'off'
    bySector = storage().getItem('apex.ghost.sector') === 'on'
  } catch {}
  function load(refresh = false) {
    if (cache && !refresh) return cache
    try {
      const data = JSON.parse(storage().getItem(storeKey) ?? '[]')
      if (Array.isArray(data)) {
        const entries = new Map((cache ?? []).map((row) => [row.key, row]))
        for (const item of data) {
          const row = parse(item)
          if (!row) continue
          const next = merge(entries.get(row.key), row)
          if (next) entries.set(row.key, next)
        }
        cache = [...entries.values()]
      }
    } catch {}
    cache ??= []
    return cache
  }
  function entry(key: string, refresh = false) {
    return load(refresh).find((row) => row.key === key)
  }
  function storeEntry(input: Entry) {
    const entries = load(true)
    const old = entries.find((row) => row.key === input.key)
    const next = merge(old, input)
    if (!next || next === old) return 'unchanged'
    cache = [next, ...entries.filter((row) => row.key !== input.key)]
    for (const budget of [traceBudget, 0]) {
      try {
        storage().setItem(storeKey, pack(cache, budget))
        return 'saved'
      } catch {}
    }
    return 'blocked'
  }
  return {
    get visible() {
      return ghost
    },
    get bySector() {
      return bySector
    },
    show(enabled: boolean, split = bySector) {
      ghost = enabled
      bySector = split
      try {
        storage().setItem(ghostKey, enabled ? 'on' : 'off')
        storage().setItem('apex.ghost.sector', split ? 'on' : 'off')
      } catch {}
    },
    open(key: string) {
      return entry(key, true)
    },
    find(key: string) {
      return entry(key, true)?.lap
    },
    sectors(key: string) {
      return entry(key)?.sectors
    },
    save(key: string, lap?: RecordLap, sectors: Mark[] = []) {
      return storeEntry({ key, lap, sectors }) === 'saved'
    },
    saveTrial(key: string, trial: Trial) {
      const status = storeEntry({ key, lap: trial.best, sectors: trial.targets })
      // Another tab may already hold a faster record. That's a successful
      // comparison even when it didn't require a write.
      trial.persisted = status !== 'blocked'
      const latest = entry(key)
      if (latest) syncTargets(trial, latest.lap, latest.sectors)
    },
  }
}
