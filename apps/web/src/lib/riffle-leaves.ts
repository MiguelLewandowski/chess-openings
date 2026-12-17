import type { Riffle } from './sound-cues'

// One riffle, seen and heard: the book on the shelf turns the same leaves, at the same moments,
// as the sound clicks them. Both read their times from here. Pure.

// How many leaves each shelf book carries (the app's riffle plays 7 or 8).
export const LEAF_SLOTS = 8
// The first leaf goes once the cover has started to swing (its own transition waits 80 ms).
export const LEAVES_START_MS = 160
// A flicked leaf snaps over fast: most of its turn is in the first few tens of milliseconds.
export const LEAF_TURN_MS = 200

// When each leaf lets go of the thumb, in ms from the moment the book opens.
export function leafOnsetsMs(r: Riffle, start = LEAVES_START_MS): number[] {
  return r.leaves.map((leaf) => start + leaf.at * 1000)
}

// When the pile settles, in ms from the moment the book opens.
export function settleMs(r: Riffle, start = LEAVES_START_MS): number {
  return start + r.settle.at * 1000
}

// Each slot of the book from the top leaf down (k = 1 is the one under the cover): its delay,
// or null for a slot this riffle does not use.
export function leafSlots(r: Riffle, slots = LEAF_SLOTS): { k: number; delayMs: number | null }[] {
  const onsets = leafOnsetsMs(r)
  return Array.from({ length: slots }, (_, i) => ({ k: i + 1, delayMs: i < onsets.length ? Math.round(onsets[i]) : null }))
}
