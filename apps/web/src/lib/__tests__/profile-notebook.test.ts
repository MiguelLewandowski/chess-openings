import { describe, expect, it } from 'vitest'
import type { LessonPawn, Notebook, PawnRank } from '@chess-openings/domain'
import { byProgress, countNotebooks, nextQueen } from '../profile-notebook'

const pawn = (lessonId: string, rank: PawnRank, nextReview: string | null = null): LessonPawn => ({
  lessonId, title: lessonId, order: 1, nextReview, rank, due: false, litSquare: null, canWalk: false,
})
const notebook = (slug: string, pawns: LessonPawn[]): Notebook => ({
  openingId: slug, slug, name: slug, language: 'pt', side: 'white', pawns,
  count: { queens: pawns.filter((p) => p.rank === 8).length, onTheWay: pawns.filter((p) => p.rank > 2 && p.rank < 8).length, canWalk: 0 },
})

describe('the first page of the profile', () => {
  const bishop = notebook('bishop', [pawn('a', 8), pawn('b', 6, '2026-12-25T12:00:00Z'), pawn('c', 2)])
  const london = notebook('london', [pawn('d', 8), pawn('e', 7, '2026-12-30T12:00:00Z'), pawn('f', 7, '2026-12-27T12:00:00Z')])

  it('counts what is known by heart and what is on the way in every notebook', () => {
    expect(countNotebooks([bishop, london])).toEqual({ queens: 2, onTheWay: 3 })
    expect(countNotebooks([])).toEqual({ queens: 0, onTheWay: 0 })
  })

  it('opens on the notebook that went furthest', () => {
    expect(byProgress([bishop, london]).map((n) => n.slug)).toEqual(['london', 'bishop'])
  })

  it('points to the pawn with fewest squares to go, the one that comes back first', () => {
    expect(nextQueen([bishop, london])).toMatchObject({ notebook: { slug: 'london' }, pawn: { lessonId: 'f' } })
  })

  it('has no next queen while every pawn is at home or a queen already', () => {
    expect(nextQueen([notebook('x', [pawn('a', 8), pawn('b', 2)])])).toBeNull()
    expect(nextQueen([])).toBeNull()
  })
})
