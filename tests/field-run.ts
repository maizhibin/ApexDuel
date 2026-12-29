import { idleControls, type Race, stepRace } from '../src/game/race.ts'

const parked = [idleControls(), idleControls()] as const

// These endurance checks measure every AI over the full distance, including
// slower classes that would miss the 30 s cut on a long mixed grid. Retain
// each actual crossing but do not let the first one close the test session.
export function stepFullField(race: Race) {
  race.firstFinish = null
  stepRace(race, parked)
}
