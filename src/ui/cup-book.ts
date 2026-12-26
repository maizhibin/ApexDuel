import { type Championship, type CupChoice, cupKey, isChoice, isCup } from '../game/cup.ts'
import type { Rules } from '../game/vehicles.ts'

const selection = 'apex.cup.last'
const key = (choice: CupChoice) => `apex.cup.v1.${cupKey(choice)}`

// Store each series, player count and difficulty independently. Read the
// selection only to reopen the cup menu, never to change the regular grid.
export function cupBook(rules: Rules, store?: Pick<Storage, 'getItem' | 'setItem'>) {
  const storage = () => store ?? localStorage
  let current: CupChoice = {
    id: 'rookie',
    mode: rules.mode === 'duel' ? 'duel' : 'solo',
    difficulty: rules.difficulty,
  }
  try {
    const previous = JSON.parse(storage().getItem(selection) ?? 'null')
    if (isChoice(previous)) current = previous
  } catch {}
  let stored = true
  const session = new Map<string, Championship>()
  return {
    get choice() {
      return current
    },
    get saved() {
      return stored
    },
    choose(choice: CupChoice) {
      if (isChoice(choice)) current = choice
    },
    find(choice = current): Championship | undefined {
      const k = key(choice)
      if (session.has(k)) return session.get(k)
      try {
        const data = JSON.parse(storage().getItem(k) ?? 'null')
        if (isCup(data) && key(data) === k) {
          session.set(k, data)
          return data
        }
      } catch {}
      return undefined
    },
    save(cup: Championship) {
      const { id, mode, difficulty } = cup
      current = { id, mode, difficulty }
      session.set(key(cup), cup)
      try {
        storage().setItem(key(cup), JSON.stringify(cup))
        stored = true
        storage().setItem(selection, JSON.stringify(current))
      } catch {
        stored = false
      }
    },
  }
}
export type CupBook = ReturnType<typeof cupBook>
