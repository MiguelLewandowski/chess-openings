import { describe, expect, it } from 'vitest'
import { APP_RIFFLE, riffleVariation } from '@/lib/sound-cues'
import { LEAF_SLOTS, LEAVES_START_MS, leafOnsetsMs, leafSlots, settleMs } from '@/lib/riffle-leaves'

const dice = [() => 0, () => 0.5, () => 0.999, Math.random]

describe('the leaves on screen and the leaves in the ear', () => {
  it('has a slot on the book for every leaf the app riffle can play', () => {
    for (const random of dice) expect(riffleVariation(APP_RIFFLE, random).leaves.length).toBeLessThanOrEqual(LEAF_SLOTS)
  })

  it('turns exactly as many leaves as the sound plays, the rest stay out of sight', () => {
    for (const random of dice) {
      const r = riffleVariation(APP_RIFFLE, random)
      const slots = leafSlots(r)
      expect(slots).toHaveLength(LEAF_SLOTS)
      expect(slots.filter((s) => s.delayMs !== null)).toHaveLength(r.leaves.length)
      expect(slots.slice(r.leaves.length).every((s) => s.delayMs === null)).toBe(true)
    }
  })

  it('turns each leaf at the moment its click sounds, the top leaf first', () => {
    for (const random of dice) {
      const r = riffleVariation(APP_RIFFLE, random)
      const onsets = leafOnsetsMs(r)
      expect(onsets).toEqual(r.leaves.map((leaf) => LEAVES_START_MS + leaf.at * 1000))
      const slots = leafSlots(r)
      slots.forEach((slot, i) => expect(slot.k).toBe(i + 1))
      expect(slots.slice(0, r.leaves.length).map((s) => s.delayMs)).toEqual(onsets.map((ms) => Math.round(ms)))
    }
  })

  it('keeps the rhythm: the leaves speed up on screen as in the ear', () => {
    const onsets = leafOnsetsMs(riffleVariation(APP_RIFFLE, () => 0.5))
    const first = onsets[1] - onsets[0]
    const last = onsets[onsets.length - 1] - onsets[onsets.length - 2]
    expect(last).toBeLessThan(first)
  })

  it('settles the pile after the last leaf, as the sound does', () => {
    const r = riffleVariation(APP_RIFFLE, () => 0.5)
    expect(settleMs(r)).toBe(LEAVES_START_MS + r.settle.at * 1000)
    expect(settleMs(r)).toBeGreaterThan(leafOnsetsMs(r)[r.leaves.length - 1])
  })
})
