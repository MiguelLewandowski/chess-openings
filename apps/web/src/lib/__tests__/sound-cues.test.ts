import { describe, expect, it } from 'vitest'
import { createPageTurnGate, riffleVariation, practiceFinishSound, sparringEndSound, type PageTurnRequest } from '@/lib/sound-cues'

const explicit = (now: number, extra: Partial<PageTurnRequest> = {}): PageTurnRequest => ({
  trigger: 'tap',
  now,
  automatic: false,
  interacted: true,
  savedSetting: null,
  place: 'landing',
  ...extra,
})

describe('createPageTurnGate', () => {
  it('turns a page for a tap', () => {
    expect(createPageTurnGate().allow(explicit(1000))).toBe(true)
  })

  it('never turns a page while the row moves by itself', () => {
    const gate = createPageTurnGate()
    expect(gate.allow(explicit(1000, { trigger: 'hover', automatic: true, savedSetting: 'on' }))).toBe(false)
    expect(gate.allow(explicit(2000, { automatic: true }))).toBe(false)
  })

  it('allows at most one page every 600 ms, so a sweep of the pointer is not a burst', () => {
    const gate = createPageTurnGate()
    const hover = (now: number) => gate.allow(explicit(now, { trigger: 'hover', savedSetting: 'on' }))
    expect(hover(1000)).toBe(true)
    expect(hover(1200)).toBe(false)
    expect(hover(1599)).toBe(false)
    expect(hover(1600)).toBe(true)
  })

  it('does not let a refused request push the next one back', () => {
    const gate = createPageTurnGate()
    expect(gate.allow(explicit(1000))).toBe(true)
    expect(gate.allow(explicit(1500))).toBe(false)
    expect(gate.allow(explicit(1600))).toBe(true)
  })

  it('stays silent when the student turned the sounds off', () => {
    expect(createPageTurnGate().allow(explicit(1000, { savedSetting: 'off' }))).toBe(false)
  })

  it('never sounds on hover before the visitor has touched the page', () => {
    expect(createPageTurnGate().allow(explicit(1000, { trigger: 'hover', interacted: false, savedSetting: 'on' }))).toBe(false)
  })

  it('on the landing, a visitor with no saved choice hears taps but not hovers', () => {
    const gate = createPageTurnGate()
    expect(gate.allow(explicit(1000, { trigger: 'hover' }))).toBe(false)
    expect(gate.allow(explicit(1001, { trigger: 'tap' }))).toBe(true)
  })

  it('on the landing, a visitor who chose sound on hears the hover too', () => {
    expect(createPageTurnGate().allow(explicit(1000, { trigger: 'hover', savedSetting: 'on' }))).toBe(true)
  })

  it('in the library, the default (on) covers the hover once the student has touched the page', () => {
    expect(createPageTurnGate().allow(explicit(1000, { trigger: 'hover', place: 'library' }))).toBe(true)
  })

  it('counts the keyboard focus as an explicit action', () => {
    expect(createPageTurnGate().allow(explicit(1000, { trigger: 'focus' }))).toBe(true)
  })
})

describe('riffleVariation', () => {
  const dice = [() => 0, () => 0.5, () => 0.999, Math.random]

  it('riffles 6 to 10 leaves in 350–600 ms, then the flap', () => {
    for (const preset of ['short', 'medium', 'long'] as const) {
      for (const random of dice) {
        const r = riffleVariation(preset, random)
        expect(r.leaves.length).toBeGreaterThanOrEqual(6)
        expect(r.leaves.length).toBeLessThanOrEqual(10)
        expect(r.flapAt).toBeGreaterThanOrEqual(0.35)
        expect(r.flapAt).toBeLessThanOrEqual(0.6)
        expect(r.leaves[r.leaves.length - 1].at).toBeLessThan(r.flapAt)
      }
    }
  })

  it('plays the leaves in order, each gap no longer than the one before (the thumb speeds up)', () => {
    for (const random of dice) {
      const { leaves } = riffleVariation('medium', random)
      expect(leaves[0].at).toBe(0)
      for (let i = 2; i < leaves.length; i++) {
        expect(leaves[i].at - leaves[i - 1].at).toBeGreaterThan(0)
        expect(leaves[i].at - leaves[i - 1].at).toBeLessThanOrEqual((leaves[i - 1].at - leaves[i - 2].at) * 1.25)
      }
    }
  })

  it('fades out: the last leaf is softer than the first', () => {
    const { leaves } = riffleVariation('medium', () => 0.5)
    expect(leaves[leaves.length - 1].gain).toBeLessThan(leaves[0].gain * 0.7)
  })

  it('stays low and middle, never in the hiss', () => {
    for (const random of dice) {
      for (const leaf of riffleVariation('long', random).leaves) {
        expect(leaf.band).toBeGreaterThan(400)
        expect(leaf.band).toBeLessThan(1600)
      }
    }
  })

  it('grows longer from the short preset to the long one', () => {
    const fixed = () => 0.5
    expect(riffleVariation('short', fixed).flapAt).toBeLessThan(riffleVariation('medium', fixed).flapAt)
    expect(riffleVariation('medium', fixed).flapAt).toBeLessThan(riffleVariation('long', fixed).flapAt)
    expect(riffleVariation('short', fixed).leaves.length).toBeLessThan(riffleVariation('long', fixed).leaves.length)
  })

  it('never riffles the same way twice', () => {
    expect(riffleVariation('medium', () => 0.1)).not.toEqual(riffleVariation('medium', () => 0.9))
  })
})

describe('practiceFinishSound', () => {
  it('celebrates the mate the student gives', () => {
    expect(practiceFinishSound({ san: 'Qxf7#', isOpponentResponse: false })).toBe('mate')
  })

  it('keeps the usual chord when the line ends without mate', () => {
    expect(practiceFinishSound({ san: 'Nf3', isOpponentResponse: false })).toBe('complete')
    expect(practiceFinishSound({ san: 'Bb5+', isOpponentResponse: false })).toBe('complete')
  })

  it('does not celebrate a mate the student takes', () => {
    expect(practiceFinishSound({ san: 'Qh4#', isOpponentResponse: true })).toBe('complete')
  })
})

describe('sparringEndSound', () => {
  it('celebrates a win by checkmate', () => {
    expect(sparringEndSound({ result: 'win', reason: 'checkmate' })).toBe('mate')
  })

  it('keeps the settled chord when the student is mated, draws or resigns', () => {
    expect(sparringEndSound({ result: 'loss', reason: 'checkmate' })).toBe('game-end')
    expect(sparringEndSound({ result: 'draw', reason: 'stalemate' })).toBe('game-end')
    expect(sparringEndSound({ result: 'loss', reason: 'resigned' })).toBe('game-end')
  })
})
