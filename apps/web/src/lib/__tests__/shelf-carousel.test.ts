import { describe, expect, it } from 'vitest'
import { approachSpeed, centeredOffset, clonesPerSide, cruiseSpeed, nearestBook, shouldCruise, wrapShift } from '../shelf-carousel'

// Phone: books of 156px with 12px of gap (a step of 168px), 5 books = a lap of 840px.
const phone = { viewport: 390, book: 156, step: 168 }

describe('clonesPerSide', () => {
  // The row wraps on every frame it moves, so the copies only need to fill the screen beyond
  // the real set: one lap on each side covers width + one lap in all.
  it('should put one copy on each side of a phone screen', () => {
    expect(clonesPerSide(390, 840)).toBe(1)
  })

  it('should put one copy on each side of a desktop screen with the catalog of today', () => {
    expect(clonesPerSide(1280, 1260)).toBe(1)
  })

  it('should add copies when one lap is narrower than half the screen', () => {
    // A single book on a wide screen: 168px per lap, 640px to cover on each side.
    expect(clonesPerSide(1280, 168)).toBe(4)
  })

  it('should not clone without a measured lap', () => {
    expect(clonesPerSide(390, 0)).toBe(0)
  })
})

describe('wrapShift', () => {
  // The real set starts at 1680px (two laps of copies before it) and is 840px long.
  const lap = { start: 1680, length: 840 }

  it('should not move while the middle of the screen is over the real set', () => {
    expect(wrapShift(1700, lap)).toBe(0)
    expect(wrapShift(2519, lap)).toBe(0)
  })

  it('should step back one lap after passing the end, the same distance so nothing jumps', () => {
    expect(wrapShift(2520, lap)).toBe(-840)
    expect(wrapShift(2600, lap)).toBe(-840)
  })

  it('should step forward one lap after passing the start', () => {
    expect(wrapShift(1679, lap)).toBe(840)
  })

  it('should take several laps at once after a long fling', () => {
    expect(wrapShift(4300, lap)).toBe(-2520)
    expect(wrapShift(100, lap)).toBe(1680)
  })
})

describe('nearestBook and centeredOffset', () => {
  it('should center a book in the screen', () => {
    // Book 3 starts at 504px; its middle (582px) goes to the middle of a 390px screen.
    expect(centeredOffset(3, phone)).toBe(387)
  })

  it('should find the book nearest the middle of the screen', () => {
    expect(nearestBook(387, phone)).toBe(3)
    expect(nearestBook(387 + 80, phone)).toBe(3)
    expect(nearestBook(387 + 90, phone)).toBe(4)
    expect(nearestBook(387 - 90, phone)).toBe(2)
  })
})

describe('cruiseSpeed and approachSpeed', () => {
  it('should cruise at about 20px a second, a little slower on a phone', () => {
    expect(cruiseSpeed(390)).toBe(16)
    expect(cruiseSpeed(1280)).toBe(22)
  })

  it('should ease the speed toward the target instead of jumping to it', () => {
    const v = approachSpeed(0, 22, 16)
    expect(v).toBeGreaterThan(0)
    expect(v).toBeLessThan(22)
    expect(approachSpeed(22, 0, 16)).toBeLessThan(22)
  })

  it('should reach the target after a long pause between frames', () => {
    expect(approachSpeed(0, 22, 1000)).toBe(22)
  })
})

describe('shouldCruise', () => {
  const calm = {
    reducedMotion: false,
    paused: false,
    hidden: false,
    offscreen: false,
    hovering: false,
    focused: false,
    touching: false,
    dragging: false,
    animating: false,
    bookOpen: false,
    resting: false,
  }

  it('should cruise when nobody is touching the shelf', () => {
    expect(shouldCruise(calm)).toBe(true)
  })

  it('should never cruise when the system asks for reduced motion', () => {
    expect(shouldCruise({ ...calm, reducedMotion: true })).toBe(false)
  })

  it.each(['paused', 'hidden', 'offscreen', 'hovering', 'focused', 'touching', 'dragging', 'animating', 'bookOpen', 'resting'] as const)(
    'should hold still when %s',
    (key) => {
      expect(shouldCruise({ ...calm, [key]: true })).toBe(false)
    },
  )
})
