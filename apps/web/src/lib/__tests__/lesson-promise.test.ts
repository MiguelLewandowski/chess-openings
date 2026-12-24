import { describe, expect, it } from 'vitest'
import type { ExerciseMove } from '@/store/GameStore'
import { promisedSquare, promiseShapes } from '../lesson-promise'

// Rook on h1, pawn on f2, both White's, at the end of the line.
const END = '6k1/7p/8/8/8/8/5P2/K6R b - - 0 1'
const move = (id: string, fen: string, arrows: string[] = []): ExerciseMove => ({ id, parentId: null, san: 'Rh1', fen, isOpponentResponse: false, coachInsights: null, visualMarkers: { arrows, circles: [] } })

describe('the square a promise is about', () => {
  it('is the first one the sentence names, in a move or alone', () => {
    expect(promisedSquare('A sua torre vai mirar h7 sem sair do lugar.')).toEqual({ square: 'h7', start: 22, end: 24 })
    expect(promisedSquare('O cavalo chega a Ce5 e olha f7.')?.square).toBe('e5')
    expect(promisedSquare('Você abre a coluna h para a torre.')).toBeNull()
  })

  it('is circled on the board, with the arrow the author drew to it', () => {
    expect(promiseShapes([move('a', END, ['Gh1h7']), move('b', END)], 'A torre mira h7.')).toEqual([
      { orig: 'h7', brush: 'red' },
      { orig: 'h1', dest: 'h7', brush: 'green' },
    ])
  })

  it('leaves out an arrow whose piece is no longer there', () => {
    expect(promiseShapes([move('a', END, ['Gd3h7'])], 'O bispo mira h7.')).toEqual([{ orig: 'h7', brush: 'red' }])
  })

  it('draws nothing for a promise without a square', () => {
    expect(promiseShapes([move('a', END, ['Gh1h7'])], 'O seu rei fica seguro.')).toEqual([])
  })
})
