import { describe, expect, it } from 'vitest'
import { pageTarget, shelfScroll } from '../shelf-carousel'

describe('shelfScroll', () => {
  it('should not overflow when every book fits', () => {
    expect(shelfScroll({ scrollLeft: 0, clientWidth: 1180, scrollWidth: 1180 })).toEqual({ overflows: false, atStart: true, atEnd: true })
  })

  it('should ignore a sub-pixel or few-pixel overflow', () => {
    expect(shelfScroll({ scrollLeft: 0, clientWidth: 1180, scrollWidth: 1182.5 }).overflows).toBe(false)
  })

  it('should be at the start, not the end, before any scroll', () => {
    expect(shelfScroll({ scrollLeft: 0, clientWidth: 390, scrollWidth: 1200 })).toEqual({ overflows: true, atStart: true, atEnd: false })
  })

  it('should be in the middle after some scroll', () => {
    expect(shelfScroll({ scrollLeft: 300, clientWidth: 390, scrollWidth: 1200 })).toEqual({ overflows: true, atStart: false, atEnd: false })
  })

  it('should be at the end when the last pixels show, with rounding slack', () => {
    expect(shelfScroll({ scrollLeft: 809.4, clientWidth: 390, scrollWidth: 1200 })).toEqual({ overflows: true, atStart: false, atEnd: true })
  })
})

describe('pageTarget', () => {
  const box = { scrollLeft: 0, clientWidth: 400, scrollWidth: 1200 }

  it('should move forward by most of a visible page', () => {
    expect(pageTarget(box, 1)).toBe(340)
  })

  it('should move back by most of a visible page', () => {
    expect(pageTarget({ ...box, scrollLeft: 500 }, -1)).toBe(160)
  })

  it('should stop at the start', () => {
    expect(pageTarget({ ...box, scrollLeft: 100 }, -1)).toBe(0)
  })

  it('should stop at the end', () => {
    expect(pageTarget({ ...box, scrollLeft: 700 }, 1)).toBe(800)
  })
})
