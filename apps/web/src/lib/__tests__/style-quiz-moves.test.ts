import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { STYLE_CARD_POSITIONS, STYLE_QUIZ, type BoardQuestion } from '@chess-openings/domain'

// The quiz positions are data in the domain, which has no chess library: the chess is checked here.
const boards = [...STYLE_QUIZ.filter((q): q is BoardQuestion => q.kind === 'board'), ...STYLE_CARD_POSITIONS]

describe('style quiz positions', () => {
  for (const question of boards) {
    it(`${question.id}: the FEN is valid and agrees with side and move number`, () => {
      const game = new Chess(question.fen)
      expect(game.turn()).toBe(question.sideToMove)
      expect(game.moveNumber()).toBe(question.moveNumber)
    })

    for (const option of question.options) {
      it(`${question.id}: ${option.san} is legal and goes ${option.from}-${option.to}`, () => {
        const played = new Chess(question.fen).move(option.san)
        expect(played.san).toBe(option.san)
        expect(played.from).toBe(option.from)
        expect(played.to).toBe(option.to)
      })
    }
  }

  it('rejects an illegal move (the check can fail)', () => {
    const morphy = boards.find((q) => q.id === 'morphy')!
    expect(() => new Chess(morphy.fen).move('Nxe5')).toThrow()
  })
})
