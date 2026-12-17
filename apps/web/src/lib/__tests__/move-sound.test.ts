import { describe, expect, it } from 'vitest'
import { moveSoundKind, soundForPositionChange, woodVariation } from '@/lib/move-sound'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

describe('moveSoundKind', () => {
  it('is a plain move for a quiet move', () => {
    expect(moveSoundKind({ san: 'e4', flags: 'b' })).toBe('move')
    expect(moveSoundKind({ san: 'Nf3', flags: 'n' })).toBe('move')
  })

  it('knocks twice for a capture, en passant included', () => {
    expect(moveSoundKind({ san: 'exd5', flags: 'c' })).toBe('capture')
    expect(moveSoundKind({ san: 'exd6', flags: 'e' })).toBe('capture')
  })

  it('knocks king then rook for castling on either side', () => {
    expect(moveSoundKind({ san: 'O-O', flags: 'k' })).toBe('castle')
    expect(moveSoundKind({ san: 'O-O-O', flags: 'q' })).toBe('castle')
  })

  it('marks a promotion, with or without capture', () => {
    expect(moveSoundKind({ san: 'e8=Q', flags: 'np' })).toBe('promote')
    expect(moveSoundKind({ san: 'dxe8=N', flags: 'cp' })).toBe('promote')
  })

  it('lets the check win over everything else, mate included', () => {
    expect(moveSoundKind({ san: 'Bxf7+', flags: 'c' })).toBe('check')
    expect(moveSoundKind({ san: 'Qxf7#', flags: 'c' })).toBe('check')
    expect(moveSoundKind({ san: 'O-O+', flags: 'k' })).toBe('check')
    expect(moveSoundKind({ san: 'e8=Q+', flags: 'np' })).toBe('check')
  })

  it('reads the SAN alone when the flags are missing', () => {
    expect(moveSoundKind({ san: 'Nxe5' })).toBe('capture')
    expect(moveSoundKind({ san: 'O-O' })).toBe('castle')
    expect(moveSoundKind({ san: 'a1=Q' })).toBe('promote')
    expect(moveSoundKind({ san: 'Kd2' })).toBe('move')
  })
})

describe('soundForPositionChange', () => {
  it('finds the move between two positions one ply apart and who played it', () => {
    expect(soundForPositionChange(START, AFTER_E4)).toEqual({ kind: 'move', color: 'white' })
  })

  it('hears a capture played by Black', () => {
    const before = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2'
    const after = 'rnbqkbnr/ppp1pppp/8/8/4p3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3'
    expect(soundForPositionChange(before, after)).toEqual({ kind: 'capture', color: 'black' })
  })

  it('hears castling and check', () => {
    const castleBefore = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'
    const castleAfter = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4'
    expect(soundForPositionChange(castleBefore, castleAfter)?.kind).toBe('castle')
    const checkBefore = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const checkAfter = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR b KQkq - 1 2'
    expect(soundForPositionChange(checkBefore, checkAfter)?.kind).toBe('move')
    const scholarBefore = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    const scholarAfter = 'r1bqkbnr/pppp1Qpp/2n5/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4'
    expect(soundForPositionChange(scholarBefore, scholarAfter)?.kind).toBe('check')
  })

  it('stays silent when nothing moved, when going back, or on a jump of several plies', () => {
    expect(soundForPositionChange(START, START)).toBeNull()
    expect(soundForPositionChange(AFTER_E4, START)).toBeNull()
    const twoPlies = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    expect(soundForPositionChange(START, twoPlies)).toBeNull()
  })

  it('stays silent on the first position and on a broken FEN', () => {
    expect(soundForPositionChange(null, START)).toBeNull()
    expect(soundForPositionChange('not a fen', START)).toBeNull()
  })
})

describe('woodVariation', () => {
  it('keeps every knock close to the base: a few percent of pitch, a little volume', () => {
    for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
      const v = woodVariation(() => r)
      expect(v.pitch).toBeGreaterThanOrEqual(0.96)
      expect(v.pitch).toBeLessThanOrEqual(1.04)
      expect(v.gain).toBeGreaterThanOrEqual(0.88)
      expect(v.gain).toBeLessThanOrEqual(1.0)
    }
  })

  it('changes from one knock to the next', () => {
    expect(woodVariation(() => 0).pitch).not.toBe(woodVariation(() => 0.9).pitch)
  })
})
