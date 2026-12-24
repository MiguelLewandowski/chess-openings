import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseSoundSetting, sounds } from '@/lib/sound'
import { comboFrequency } from '@/lib/sound-scores'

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

describe('unlocking the audio on the first gesture', () => {
  // A fresh module each time: the listeners are set up when it loads.
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllGlobals())

  // A window that keeps its listeners, so the test can fire a real-looking gesture at it.
  function fakeWindow() {
    const listeners = new Map<string, ((event: unknown) => void)[]>()
    const created: unknown[] = []
    function FakeContext(this: Record<string, unknown>) {
      created.push(this)
      const node = () => ({ connect: (next: unknown) => next ?? node(), gain: { value: 0 }, frequency: { value: 0 }, Q: { value: 0 }, type: '' })
      Object.assign(this, { state: 'running', currentTime: 0, destination: {}, createBiquadFilter: node, createGain: node, resume: () => Promise.resolve() })
    }
    const win = {
      localStorage: { getItem: () => null },
      AudioContext: FakeContext,
      addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
      removeEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn)),
      dispatchEvent: () => true,
    }
    const fire = (type: string) => {
      for (const fn of listeners.get(type) ?? []) fn({ type })
    }
    return { win, listeners, created, fire }
  }

  it.each(['pointerdown', 'keydown', 'touchstart'])('opens the audio on the first %s anywhere on the page', async (gesture) => {
    const { win, created, fire, listeners } = fakeWindow()
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } })
    vi.stubGlobal('window', win)
    const { userHasTouched } = await import('@/lib/sound')
    expect(userHasTouched()).toBe(false)
    expect(created).toHaveLength(0)
    fire(gesture)
    expect(userHasTouched()).toBe(true)
    expect(created).toHaveLength(1)
    // One listener for the whole page, removed once it has done its job.
    expect(listeners.get(gesture)).toHaveLength(0)
  })

  it('plays the first sound once its score arrives, and drops one that would come too late', async () => {
    const { win, fire } = fakeWindow()
    const played: string[] = []
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } })
    vi.stubGlobal('window', { ...win, dispatchEvent: (event: CustomEvent) => played.push(event.detail) })
    const silent = () => () => {}
    let arrive = () => {}
    vi.doMock('@/lib/sound-scores', async () => {
      await new Promise<void>((resolve) => (arrive = resolve))
      return { scores: { move: silent, correct: silent } }
    })
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    const { sounds } = await import('@/lib/sound')
    fire('pointerdown')
    sounds.move('move')
    now.mockReturnValue(1000)
    sounds.correct(1)
    await vi.waitFor(() => expect(arrive).not.toBeUndefined())
    await new Promise((resolve) => setTimeout(resolve, 20))
    arrive()
    await vi.waitFor(() => expect(played).toEqual(['correct']))
    sounds.move('capture', { opponent: true })
    expect(played).toEqual(['correct', 'move:capture:opponent'])
    now.mockRestore()
    vi.doUnmock('@/lib/sound-scores')
  })

  it('does not open it on a mere hover (the browser would refuse)', async () => {
    const { win, created, fire } = fakeWindow()
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } })
    vi.stubGlobal('window', win)
    const { userHasTouched } = await import('@/lib/sound')
    fire('pointerover')
    fire('mouseover')
    expect(userHasTouched()).toBe(false)
    expect(created).toHaveLength(0)
  })
})
