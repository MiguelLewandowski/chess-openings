import { XP_LEVEL_STEP, levelFromXp } from './Level'

// The levels have the names of the crafts that work on a book, from the apprentice to the master.
// Each craft spans a few numeric levels; the numbers stay (they are what the XP curve counts) and
// the craft is how the interface names them. Crafts 3 and 5 start on the levels the milestones
// already reward (level 5 and level 10).
export const CRAFTS = [
  { key: 'apprentice', minLevel: 1 },
  { key: 'copyist', minLevel: 3 },
  { key: 'annotator', minLevel: 5 },
  { key: 'reviewer', minLevel: 7 },
  { key: 'master', minLevel: 10 },
] as const

export type CraftKey = (typeof CRAFTS)[number]['key']
export type Craft = (typeof CRAFTS)[number]

// The XP at which a level starts: level n costs n × XP_LEVEL_STEP to leave (see levelFromXp).
export function xpToReachLevel(level: number): number {
  const n = Math.max(1, Math.floor(level))
  return (XP_LEVEL_STEP * (n - 1) * n) / 2
}

export function craftForLevel(level: number): Craft {
  let found: Craft = CRAFTS[0]
  for (const craft of CRAFTS) if (level >= craft.minLevel) found = craft
  return found
}

export interface CraftProgress {
  craft: CraftKey
  // Position in CRAFTS (0 to 4).
  index: number
  // The next craft; null for the master.
  next: CraftKey | null
  // XP where the current craft starts and where the next one does (null for the master).
  xpFloor: number
  xpNext: number | null
  // How far along the way to the next craft (0 to 1); 1 for the master.
  share: number
}

export function craftProgress(xp: number): CraftProgress {
  const craft = craftForLevel(levelFromXp(xp).level)
  const index = CRAFTS.findIndex((c) => c.key === craft.key)
  const next = CRAFTS[index + 1] ?? null
  const xpFloor = xpToReachLevel(craft.minLevel)
  if (!next) return { craft: craft.key, index, next: null, xpFloor, xpNext: null, share: 1 }
  const xpNext = xpToReachLevel(next.minLevel)
  const share = Math.min(1, Math.max(0, (Math.max(0, xp) - xpFloor) / (xpNext - xpFloor)))
  return { craft: craft.key, index, next: next.key, xpFloor, xpNext, share }
}
