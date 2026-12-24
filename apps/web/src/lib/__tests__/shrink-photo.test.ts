import { describe, expect, it } from 'vitest'
import { centerSquare } from '../shrink-photo'

describe('centerSquare', () => {
  it('takes the middle of a wide and of a tall picture', () => {
    expect(centerSquare(600, 400)).toEqual({ left: 100, top: 0, side: 400 })
    expect(centerSquare(400, 1000)).toEqual({ left: 0, top: 300, side: 400 })
  })
})
