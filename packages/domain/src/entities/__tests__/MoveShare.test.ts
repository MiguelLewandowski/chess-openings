import { describe, expect, it } from 'vitest'
import { readShareTag } from '../MoveShare'

describe('readShareTag', () => {
  it('should read a share and be null without the tag', () => {
    expect(readShareTag('0.527')).toBe(0.527)
    expect(readShareTag('0')).toBe(0)
    expect(readShareTag(undefined)).toBeNull()
  })

  it('should refuse what is not between 0 and 1', () => {
    for (const tag of ['', 'metade', '53', '-0.1', '0.5 0.6']) expect(() => readShareTag(tag)).toThrow('[%share]')
  })
})
