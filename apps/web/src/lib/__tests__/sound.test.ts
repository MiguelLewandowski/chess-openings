import { afterEach, describe, expect, it, vi } from 'vitest'
import { comboFrequency, parseSoundSetting, sounds } from '@/lib/sound'

describe('parseSoundSetting', () => {
  it('is on unless the student turned it off', () => {
    expect(parseSoundSetting(null)).toBe(true)
    expect(parseSoundSetting('junk')).toBe(true)
    expect(parseSoundSetting('off')).toBe(false)
    expect(parseSoundSetting('on')).toBe(true)
  })
})

describe('comboFrequency', () => {
  it('climbs a pentatonic step for each move of the combo', () => {
    expect(comboFrequency(2)).toBeGreaterThan(comboFrequency(1))
    expect(comboFrequency(5)).toBeGreaterThan(comboFrequency(4))
  })

  it('stops climbing at the top of the scale, so a long combo never gets shrill', () => {
    expect(comboFrequency(50)).toBe(comboFrequency(8))
  })

  it('stays low and warm, even at the top of a long combo', () => {
    expect(comboFrequency(50)).toBeLessThan(700)
  })

  it('treats no combo like the first note', () => {
    expect(comboFrequency(0)).toBe(comboFrequency(1))
  })
})

describe('sounds', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('creates no audio context before the student has touched the page', () => {
    const Ctor = vi.fn()
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } })
    vi.stubGlobal('window', { localStorage: { getItem: () => null }, AudioContext: Ctor })
    sounds.move('move')
    sounds.correct(1)
    sounds.mate()
    sounds.pageTurn()
    expect(Ctor).not.toHaveBeenCalled()
  })

  it('stays silent, without throwing, when the browser refuses an audio context', () => {
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } })
    vi.stubGlobal('window', {
      localStorage: { getItem: () => null },
      AudioContext: function Refuse() {
        throw new Error('NotAllowedError')
      },
    })
    expect(() => sounds.correct(1)).not.toThrow()
    expect(() => sounds.move('capture', { opponent: true })).not.toThrow()
    expect(() => sounds.mate()).not.toThrow()
    expect(() => sounds.pageTurn()).not.toThrow()
  })
})
