import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { moveFacts } from '../repertoire/move-facts'

const after = (line: string): string => {
  const chess = new Chess()
  for (const san of line.split(' ').filter(Boolean)) chess.move(san)
  return chess.fen()
}
const facts = (line: string, san: string) => moveFacts(after(line), san)
const kinds = (fen: string, san: string) => moveFacts(fen, san).map(({ kind }) => kind)

describe('moveFacts', () => {
  it('should say what the answers to 1.d4 do', () => {
    expect(facts('d4', 'd5')).toEqual([{ kind: 'claims-center' }, { kind: 'guards', square: 'e4' }])
    expect(facts('d4', 'Nf6')).toEqual([{ kind: 'guards', square: 'e4' }, { kind: 'develops', piece: 'n' }])
    expect(facts('d4 d5 c4', 'e6')).toEqual([{ kind: 'holds', square: 'd5' }, { kind: 'frees-bishop', square: 'f8' }])
  })

  describe('castles', () => {
    it('should hold for castling and not for a king move', () => {
      expect(kinds('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O')).toContain('castles')
      expect(kinds('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'Kf1')).not.toContain('castles')
    })
  })

  describe('claims-center', () => {
    it('should hold for a pawn on a central square, not for a knight there nor a pawn beside it', () => {
      expect(kinds(after(''), 'e4')).toContain('claims-center')
      expect(kinds(after(''), 'c4')).not.toContain('claims-center')
      expect(kinds(after('Nf3 e6'), 'Nd4')).not.toContain('claims-center')
    })
  })

  describe('guards', () => {
    it('should hold when the pawn that steps there can be taken', () => {
      expect(facts('', 'Nf3')).toContainEqual({ kind: 'guards', square: 'e5' })
    })

    it('should not hold for a pinned knight, although it looks at the square', () => {
      // On f6 the knight stands between the bishop on b2 and its own king on h8.
      const pinned = '7k/3n4/8/8/8/8/PBP1P1PP/6K1 b - - 0 1'
      expect(moveFacts(pinned, 'Nf6')).not.toContainEqual({ kind: 'guards', square: 'e4' })
      // Without the bishop the same move does guard it.
      expect(moveFacts('7k/3n4/8/8/8/8/P1P1P1PP/6K1 b - - 0 1', 'Nf6')).toContainEqual({ kind: 'guards', square: 'e4' })
    })

    it('should not hold when no pawn can step there', () => {
      expect(kinds('4k3/3n4/8/8/8/8/8/4K3 b - - 0 1', 'Nf6')).not.toContain('guards')
    })
  })

  describe('holds', () => {
    it('should hold for a new guard of an attacked pawn', () => {
      expect(facts('d4 d5 c4', 'c6')[0]).toEqual({ kind: 'holds', square: 'd5' })
    })

    it('should not hold when nothing attacks it, or the piece already guarded it', () => {
      expect(kinds(after('d4 d5 Nf3'), 'c6')).not.toContain('holds')
      expect(kinds('4k3/8/8/3p4/2P5/8/3q4/4K3 b - - 0 1', 'Qd4')).not.toContain('holds')
    })
  })

  describe('challenges', () => {
    it('should hold for a pawn that faces a central pawn, not for one that does not', () => {
      expect(facts('d4 d5', 'c4')).toContainEqual({ kind: 'challenges', square: 'd5' })
      expect(kinds(after('d4 e6'), 'c4')).not.toContain('challenges')
    })
  })

  describe('attacks', () => {
    it('should hold for what is loose or worth more', () => {
      expect(facts('e4', 'Nf6')[0]).toEqual({ kind: 'attacks', piece: 'p', square: 'e4' })
      expect(facts('d4 d5 Bf4 Nc6 e3', 'e5')[0]).toEqual({ kind: 'attacks', piece: 'b', square: 'f4' })
    })

    it('should not hold for a guarded pawn', () => {
      expect(kinds(after('e4 e6 Nc3'), 'Nf6')).not.toContain('attacks')
    })
  })

  describe('takes', () => {
    it('should name what was taken, also en passant', () => {
      expect(facts('d4 d5 c4', 'dxc4')[0]).toEqual({ kind: 'takes', piece: 'p', square: 'c4' })
      expect(facts('e4 a6 e5 d5', 'exd6')[0]).toEqual({ kind: 'takes', piece: 'p', square: 'd6' })
      expect(kinds(after('d4 d5 c4'), 'e6')).not.toContain('takes')
    })
  })

  describe('develops', () => {
    it('should hold for a piece that leaves home, not for one already out', () => {
      expect(facts('d4 g6', 'Bf4')).toContainEqual({ kind: 'develops', piece: 'b' })
      expect(kinds(after('d4 g6 Bf4 Bg7'), 'Bg3')).not.toContain('develops')
    })
  })

  describe('frees-bishop', () => {
    it('should hold when the bishop had no way out and gets one', () => {
      expect(facts('d4 d5 c4', 'e6')).toContainEqual({ kind: 'frees-bishop', square: 'f8' })
    })

    it('should not hold when it could already move, or still cannot', () => {
      expect(kinds(after('d4 d5 c4 e6 Nc3'), 'g6')).not.toContain('frees-bishop')
      expect(kinds(after('d4 d5 c4'), 'c6')).not.toContain('frees-bishop')
    })
  })
})
