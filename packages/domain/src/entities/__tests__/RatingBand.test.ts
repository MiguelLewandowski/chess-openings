import { describe, expect, it } from 'vitest'
import { RATING_BANDS, bandAfter, bandOf, chesscomRange, lichessRating, nextBand } from '../RatingBand'

describe('bandOf', () => {
  it('should put each limit in the band it opens', () => {
    expect([0, 999, 1000, 1399, 1400, 1799, 1800, 2600].map(bandOf)).toEqual([
      'UP_TO_1000', 'UP_TO_1000', 'FROM_1000', 'FROM_1000', 'FROM_1400', 'FROM_1400', 'FROM_1800', 'FROM_1800',
    ])
  })

  it('should have nothing above the last one', () => {
    expect(nextBand('FROM_1000')).toBe('FROM_1400')
    expect(nextBand('FROM_1800')).toBeNull()
  })
})

describe('bandAfter', () => {
  it('should not change the list of who swings around a limit', () => {
    expect(bandAfter('FROM_1000', 1449)).toBe('FROM_1000')
    expect(bandAfter('FROM_1400', 1351)).toBe('FROM_1400')
  })

  it('should change past the slack, both ways and by more than one band', () => {
    expect(bandAfter('FROM_1000', 1450)).toBe('FROM_1400')
    expect(bandAfter('FROM_1400', 1349)).toBe('FROM_1000')
    expect(bandAfter('UP_TO_1000', 1900)).toBe('FROM_1800')
  })
})

describe('lichessRating', () => {
  it('should leave a Lichess rating alone', () => {
    expect(lichessRating({ platform: 'lichess', speed: 'blitz', rating: 900 })).toBe(900)
  })

  it('should read the published rows', () => {
    expect(lichessRating({ platform: 'chesscom', speed: 'blitz', rating: 900 })).toBe(1360)
    expect(lichessRating({ platform: 'chesscom', speed: 'rapid', rating: 1170 })).toBe(1555)
  })

  it('should go in a straight line between two rows', () => {
    // Half way from 900 to 1000: half way from 1360 to 1425, 1392.5.
    expect(lichessRating({ platform: 'chesscom', speed: 'blitz', rating: 950 })).toBe(1393)
  })

  it('should not guess outside what was measured', () => {
    expect(lichessRating({ platform: 'chesscom', speed: 'blitz', rating: 499 })).toBeNull()
    expect(lichessRating({ platform: 'chesscom', speed: 'rapid', rating: 814 })).toBeNull()
    expect(lichessRating({ platform: 'chesscom', speed: 'classical', rating: 1200 })).toBeNull()
  })

  it('should stop at the last row for who is above it', () => {
    expect(lichessRating({ platform: 'chesscom', speed: 'blitz', rating: 3200 })).toBe(2745)
  })
})

describe('chesscomRange', () => {
  it('should give the bands in Chess.com ratings, and nothing where nobody measured', () => {
    expect(RATING_BANDS.map(chesscomRange)).toEqual([null, { from: 500, to: 950 }, { from: 950, to: 1550 }, { from: 1550, to: null }])
  })
})
