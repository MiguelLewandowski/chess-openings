import { describe, expect, it } from 'vitest'
import { createPageTurnGate, pageTurnVariation, practiceFinishSound, sparringEndSound, type PageTurnRequest } from '@/lib/sound-cues'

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

describe('pageTurnVariation', () => {
  it('stays short (250–400 ms) and near its tone, whatever the dice say', () => {
    for (const r of [0, 0.5, 0.999]) {
      const v = pageTurnVariation(() => r)
      expect(v.duration).toBeGreaterThanOrEqual(0.25)
      expect(v.duration).toBeLessThanOrEqual(0.4)
      expect(v.tone).toBeGreaterThan(0.85)
      expect(v.tone).toBeLessThan(1.15)
    }
  })

  it('changes from one page to the next', () => {
    expect(pageTurnVariation(() => 0)).not.toEqual(pageTurnVariation(() => 0.9))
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
