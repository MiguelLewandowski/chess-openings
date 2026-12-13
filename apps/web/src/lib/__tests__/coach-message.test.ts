import { describe, expect, it } from 'vitest'
import { coachComment, gameCopy, moveLabel } from '@/lib/coach-message'

describe('coachComment', () => {
  it('returns the comment when present and not an error annotation', () => {
    expect(coachComment({ coachInsights: { comment: 'Controle o centro' } })).toBe('Controle o centro')
  })

  it('returns null when there is no comment', () => {
    expect(coachComment({ coachInsights: null })).toBeNull()
    expect(coachComment({ coachInsights: {} })).toBeNull()
  })

  it('hides raw "Erro" annotations carried over from the PGN import', () => {
    expect(coachComment({ coachInsights: { comment: 'Erro: lance fraco' } })).toBeNull()
  })
})

describe('gameCopy', () => {
  it('formats move narration in pt-BR', () => {
    expect(gameCopy.goodMove('e4')).toBe('Bom lance: e4')
    expect(gameCopy.opponentPlayed('e5')).toBe('Adversário jogou e5. Sua vez!')
    expect(gameCopy.hintMove('Bxf7+')).toBe('O lance é Bxf7+. Jogue-o no tabuleiro.')
  })
})

describe('moveLabel', () => {
  it('numbers a white move and translates the piece to Portuguese', () => {
    // FEN after 2.Nf3: Black to move, move 2.
    expect(moveLabel('Nf3', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2')).toBe('2.Cf3')
  })

  it('numbers a black move with the ellipsis', () => {
    // FEN after 1...e5: White to move, move 2, so the move was Black's first.
    expect(moveLabel('e5', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2')).toBe('1...e5')
  })

  it('falls back to the bare move when the FEN has no counter', () => {
    expect(moveLabel('Qh5', 'not a fen')).toBe('Dh5')
  })
})
