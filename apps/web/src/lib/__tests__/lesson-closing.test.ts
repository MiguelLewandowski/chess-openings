import { describe, expect, it } from 'vitest'
import type { ExerciseMove } from '@/store/GameStore'
import { closingVerdict, lessonIdeas, moveToKeep } from '@/lib/lesson-closing'

const move = (id: string, parentId: string | null, san: string, isOpponentResponse = false) =>
  ({ id, parentId, san, fen: `fen-${id}`, isOpponentResponse, isMainLine: true }) as unknown as ExerciseMove
const line = [move('1', null, 'e4'), move('2', '1', 'e5', true), move('3', '2', 'Bc4'), move('4', '3', 'Nf6', true), move('5', '4', 'd3')]
const clean = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

describe('lessonIdeas', () => {
  it('keeps the first sentence of the plan and one reason per move, the plan apart', () => {
    const { idea, reasons } = lessonIdeas([
      { fen: 'a', coachInsights: { comment: 'Ocupa o centro. E abre o bispo.' } },
      { fen: 'b', coachInsights: { comment: 'Defende e4. Plano: rocar pequeno. Depois, atacar.' } },
    ] as never)
    expect(idea).toBe('rocar pequeno.')
    expect(reasons).toEqual({ a: 'Ocupa o centro.', b: 'Defende e4.' })
  })

  it('has no idea for a lesson without a plan', () => {
    expect(lessonIdeas([{ fen: 'a', coachInsights: { comment: 'Ocupa o centro.' } }] as never).idea).toBeNull()
  })
})

describe('moveToKeep', () => {
  it('is the first move missed, else the first one shown', () => {
    expect(moveToKeep(line, { missed: [{ move: 2 }, { move: 3 }], helped: [] })?.san).toBe('Bc4')
    expect(moveToKeep(line, { missed: [], helped: [{ move: 1, help: 'piece' }, { move: 3, help: 'answer' }] })?.san).toBe('d3')
    expect(moveToKeep(line, { missed: [], helped: [] })).toBeNull()
  })
})

describe('closingVerdict', () => {
  it('follows the grade, before and after the server answers', () => {
    expect(closingVerdict(null, clean, line, true)).toBe('fromMemory')
    expect(closingVerdict(null, { ...clean, pieceHints: 1 }, line, true)).toBe('remembered')
    expect(closingVerdict(null, { ...clean, mistakes: 2, revealedMoves: 2 }, line, true)).toBe('almost')
    // The grade alone would pass, but the pawn stands still.
    expect(closingVerdict(null, { ...clean, revealedMoves: 1 }, line, true)).toBe('almost')
  })

  it('does not speak of memory in a tutorial', () => {
    expect(closingVerdict(null, clean, line, false)).toBe('lessonDone')
  })
})
