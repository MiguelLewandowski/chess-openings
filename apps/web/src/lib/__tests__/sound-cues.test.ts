import { describe, expect, it } from 'vitest'
import { createPageTurnGate, riffleVariation, practiceFinishSound, sparringEndSound, type PageTurnRequest } from '@/lib/sound-cues'

const explicit = (now: number, extra: Partial<PageTurnRequest> = {}): PageTurnRequest => ({
  trigger: 'tap',
  now,
  automatic: false,
  interacted: true,
  savedSetting: null,
  ...extra,
})

describe('createPageTurnGate', () => {
  it('turns a page for a tap', () => {
    expect(createPageTurnGate().allow(explicit(1000))).toBe(true)
  })

  it('never turns a page while the row moves by itself', () => {
    const gate = createPageTurnGate()
    expect(gate.allow(explicit(1000, { trigger: 'hover', automatic: true }))).toBe(false)
    expect(gate.allow(explicit(2000, { automatic: true }))).toBe(false)
  })

  it('allows at most one page every 600 ms, so a sweep of the pointer is not a burst', () => {
    const gate = createPageTurnGate()
    const hover = (now: number) => gate.allow(explicit(now, { trigger: 'hover' }))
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
    const gate = createPageTurnGate()
    expect(gate.allow(explicit(1000, { savedSetting: 'off' }))).toBe(false)
    expect(gate.allow(explicit(2000, { trigger: 'hover', savedSetting: 'off' }))).toBe(false)
  })

  it('is on by default: a visitor who never chose hears the first tap on a book', () => {
    expect(createPageTurnGate().allow(explicit(1000, { savedSetting: null }))).toBe(true)
  })

  it('is on by default for the hover too, once the visitor has clicked, tapped or typed anywhere', () => {
    expect(createPageTurnGate().allow(explicit(1000, { trigger: 'hover', savedSetting: null }))).toBe(true)
  })

  it('cannot sound on a hover before any click, tap or key: the browser does not allow it', () => {
    expect(createPageTurnGate().allow(explicit(1000, { trigger: 'hover', interacted: false }))).toBe(false)
  })

  it('counts the keyboard focus as an explicit action', () => {
    expect(createPageTurnGate().allow(explicit(1000, { trigger: 'focus' }))).toBe(true)
  })
})

describe('riffleVariation', () => {
  const dice = [() => 0, () => 0.5, () => 0.999, Math.random]
  const presets = ['thick', 'pocket', 'hardcover'] as const

  it('lets 7 to 10 leaves go in 0.45–0.6 s, then the pile settles, within the 600 ms limiter', () => {
    for (const preset of presets) {
      for (const random of dice) {
        const r = riffleVariation(preset, random)
        expect(r.leaves.length).toBeGreaterThanOrEqual(7)
        expect(r.leaves.length).toBeLessThanOrEqual(10)
        expect(r.settle.at).toBeGreaterThanOrEqual(0.4)
        expect(r.settle.at + r.settle.length).toBeGreaterThanOrEqual(0.45)
        expect(r.settle.at + r.settle.length).toBeLessThanOrEqual(0.6)
        expect(r.leaves[r.leaves.length - 1].at).toBeLessThan(r.settle.at)
      }
    }
  })

  it('ends the hardcover (the one the app plays) by 0.58 s, clear of the next one 0.6 s later', () => {
    for (const random of dice) {
      const r = riffleVariation('hardcover', random)
      expect(r.settle.at + r.settle.length).toBeLessThanOrEqual(0.58)
    }
  })

  it('lets the leaves go in order, each gap no longer than the one before (the thumb speeds up)', () => {
    for (const preset of presets) {
      for (const random of dice) {
        const { leaves } = riffleVariation(preset, random)
        expect(leaves[0].at).toBe(0)
        for (let i = 2; i < leaves.length; i++) {
          expect(leaves[i].at - leaves[i - 1].at).toBeGreaterThan(0)
          expect(leaves[i].at - leaves[i - 1].at).toBeLessThanOrEqual((leaves[i - 1].at - leaves[i - 2].at) * 1.25)
        }
      }
    }
  })

  it('gives every leaf a dry click and a short slide, both low or middle, never in the hiss', () => {
    for (const preset of presets) {
      for (const random of dice) {
        for (const leaf of riffleVariation(preset, random).leaves) {
          expect(leaf.click).toBeGreaterThan(500)
          expect(leaf.click).toBeLessThanOrEqual(1500)
          expect(leaf.slide).toBeGreaterThan(300)
          expect(leaf.slide).toBeLessThan(leaf.click)
          expect(leaf.slideLength).toBeGreaterThanOrEqual(0.012)
          expect(leaf.slideLength).toBeLessThanOrEqual(0.06)
        }
      }
    }
  })

  it('never turns two leaves alike', () => {
    const { leaves } = riffleVariation('thick', Math.random)
    expect(new Set(leaves.map((l) => l.click.toFixed(1))).size).toBeGreaterThan(leaves.length / 2)
  })

  it('fades out: the last leaf is softer than the first', () => {
    for (const preset of presets) {
      const { leaves } = riffleVariation(preset, () => 0.5)
      expect(leaves[leaves.length - 1].gain).toBeLessThan(leaves[0].gain * 0.7)
    }
  })

  it('drags the thumb along the edge, quietly and low, under the whole run', () => {
    for (const preset of presets) {
      const r = riffleVariation(preset, () => 0.5)
      expect(r.drag.band).toBeLessThan(700)
      expect(r.drag.level).toBeLessThan(r.leaves[0].gain * 0.4)
    }
  })

  it('ends with a muffled tap of the settling pile, not a loud flap', () => {
    for (const preset of presets) {
      const r = riffleVariation(preset, () => 0.5)
      expect(r.settle.band).toBeLessThanOrEqual(450)
      expect(r.settle.gain).toBeLessThanOrEqual(r.leaves[0].gain)
    }
  })

  it('sounds heavier on a big hardcover than on a pocket book', () => {
    const fixed = () => 0.5
    const pocket = riffleVariation('pocket', fixed)
    const hardcover = riffleVariation('hardcover', fixed)
    expect(hardcover.leaves[0].slide).toBeLessThan(pocket.leaves[0].slide)
    expect(hardcover.settle.band).toBeLessThan(pocket.settle.band)
    expect(hardcover.leaves.length).toBeLessThan(pocket.leaves.length)
  })

  it('never riffles the same way twice', () => {
    expect(riffleVariation('thick', () => 0.1)).not.toEqual(riffleVariation('thick', () => 0.9))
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
