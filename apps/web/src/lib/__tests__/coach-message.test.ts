import { describe, expect, it } from 'vitest'
import { chess } from '@/i18n/messages/chess'
import { coachComment, coachLine, moveLabel, narrationText } from '@/lib/coach-message'

// FEN after 2.Nf3: Black to move, move 2.
const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'
// FEN after 1...e5: White to move, move 2, so the move was Black's first.
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2'

const context = (locale: 'pt' | 'en' | 'es', courseLanguage: 'pt' | 'en' | 'es', style: 'algebraic' | 'words' = 'algebraic') => ({
  messages: chess[locale].narration,
  locale,
  courseLanguage,
  style,
})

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

describe('moveLabel', () => {
  it('numbers a white move in the letters of each language', () => {
    expect(moveLabel('Nf3', AFTER_NF3, 'pt')).toBe('2.Cf3')
    expect(moveLabel('Nf3', AFTER_NF3, 'en')).toBe('2.Nf3')
    expect(moveLabel('Nf3', AFTER_NF3, 'es')).toBe('2.Cf3')
  })

  it('numbers a black move with the ellipsis', () => {
    expect(moveLabel('e5', AFTER_E5, 'pt')).toBe('1...e5')
  })

  it('falls back to the bare move when the FEN has no counter', () => {
    expect(moveLabel('Qh5', 'not a fen', 'pt')).toBe('Dh5')
    expect(moveLabel('Qh5', 'not a fen', 'en')).toBe('Qh5')
    expect(moveLabel('Bc4', 'not a fen', 'es')).toBe('Ac4')
  })
})

describe('narrationText', () => {
  it('says the generic lines in the language of the interface', () => {
    expect(narrationText(coachLine.copy('yourTurn'), context('pt', 'pt'))).toEqual({
      text: 'Sua vez! Jogue a linha de memória.',
      language: 'pt',
    })
    expect(narrationText(coachLine.copy('yourTurn'), context('en', 'pt')).text).toBe('Your turn! Play the line from memory.')
    expect(narrationText(coachLine.copy('illegalMove'), context('es', 'pt')).text).toBe('¡Jugada ilegal!')
  })

  it('writes the move in the letters of the course, to match its comments', () => {
    const good = coachLine.move('goodMove', 'Nf3', AFTER_NF3)
    expect(narrationText(good, context('pt', 'pt')).text).toBe('Bom lance: 2.Cf3')
    expect(narrationText(good, context('en', 'en')).text).toBe('Good move: 2.Nf3')
    expect(narrationText(good, context('en', 'pt')).text).toBe('Good move: 2.Cf3')
    expect(narrationText(coachLine.move('hintMove', 'e5', AFTER_E5), context('es', 'es')).text).toBe(
      'La jugada es 1...e5. Juégala en el tablero.',
    )
  })

  it('spells the move out in the language of the sentence', () => {
    const played = coachLine.move('opponentPlayed', 'Nf3', AFTER_NF3)
    expect(narrationText(played, context('pt', 'pt', 'words')).text).toBe('Adversário jogou 2. cavalo para f3. Sua vez!')
    expect(narrationText(played, context('en', 'pt', 'words')).text).toBe('Opponent played 2. knight to f3. Your turn!')
    expect(narrationText(played, context('es', 'en', 'words')).text).toBe('El rival jugó 2. caballo a f3. ¡Tu turno!')
  })

  it("keeps the coach's own words in the course language, with its glossary", () => {
    const comment = coachLine.text('Depois de 2.Cf3 o jogo segue.')
    expect(narrationText(comment, context('en', 'pt'))).toEqual({ text: 'Depois de 2.Cf3 o jogo segue.', language: 'pt' })
    expect(narrationText(comment, context('en', 'pt', 'words')).text).toBe('Depois de 2. cavalo para f3 o jogo segue.')
  })
})
