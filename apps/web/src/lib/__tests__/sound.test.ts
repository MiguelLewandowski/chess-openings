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

  it('treats no combo like the first note', () => {
    expect(comboFrequency(0)).toBe(comboFrequency(1))
  })
})

describe('sounds', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('stays silent, without throwing, when the browser refuses an audio context', () => {
    vi.stubGlobal('window', {
      localStorage: { getItem: () => null },
      AudioContext: function Refuse() {
        throw new Error('NotAllowedError')
      },
    })
    expect(() => sounds.correct(1)).not.toThrow()
  })
})
