import { describe, expect, it } from 'vitest'
import { studyDaysBetween, type ExerciseCompletion, type PawnRank } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { pawnClosing, pawnDates, pawnFileLabel, pawnLabel } from '@/lib/pawn'

const t = messagesFor('pt').pawn
const now = new Date('2026-12-24T15:00:00Z')
const run = (from: PawnRank, to: PawnRank, more: { quality?: number; daysAway?: number | null; intervalDays?: number; back?: string } = {}): ExerciseCompletion => ({
  quality: more.quality ?? 5,
  xpEarned: 15,
  intervalDays: more.intervalDays ?? 1,
  nextReview: more.back ?? '2026-12-25T15:00:00Z',
  pawn: { from, to, daysAway: more.daysAway ?? null },
})
const said = (completion: ExerciseCompletion) => pawnClosing(t, 'pt', completion, now)

describe('pawnClosing', () => {
  it('leaves home and says when the line comes back', () => {
    expect(said(run(2, 5))).toEqual({ promoted: false, headline: 'Seu peão saiu de casa.', back: 'Volta amanhã.' })
  })

  it('never moves back after a mistake, and says so', () => {
    expect(said(run(6, 6, { quality: 2, daysAway: 6 }))?.headline).toBe('O peão segurou a casa.')
  })

  it('waits when the line is replayed before its day', () => {
    expect(said(run(6, 6, { quality: 5, daysAway: null, intervalDays: 6, back: '2026-12-28T15:00:00Z' }))?.headline).toBe('O peão espera o dia da volta.')
  })

  it('becomes a queen with the days the line stayed in memory, and its next date', () => {
    expect(said(run(7, 8, { daysAway: 16, intervalDays: 45, back: '2027-02-07T15:00:00Z' }))).toEqual({
      promoted: true,
      headline: 'Você lembrou desta linha depois de 16 dias.',
      back: 'Volta em 45 dias.',
    })
  })

  it('gives a remembered queen one sentence and never takes the queen away', () => {
    expect(said(run(8, 8, { daysAway: 45, intervalDays: 100 }))).toMatchObject({ promoted: false, headline: 'Lembrou depois de 45 dias.' })
    expect(said(run(8, 8, { quality: 1, daysAway: 45 }))?.headline).toBe('A dama fica no lugar.')
  })

  it('has nothing to say of a run that moves no pawn (a card, a tutorial)', () => {
    expect(said({ ...run(2, 5), pawn: null })).toBeNull()
  })
})

describe('pawnDates', () => {
  const days = (completion: ExerciseCompletion) => pawnDates(completion).map(({ rank, date }) => [rank, studyDaysBetween(now, date)])

  it('gives each square ahead the first day the line can take the pawn there', () => {
    expect(days(run(2, 5))).toEqual([[6, 1], [7, 7], [8, 22]])
  })

  it('starts over from tomorrow when the run failed', () => {
    expect(days(run(2, 4, { quality: 1 }))).toEqual([[5, 1], [6, 2], [7, 8], [8, 23]])
  })

  it('keeps the date of the coming review when the line was replayed before its day', () => {
    expect(days(run(6, 6, { intervalDays: 6, back: '2026-12-28T15:00:00Z' }))).toEqual([[7, 4], [8, 19]])
  })

  it('has no square ahead of a queen, nor of a run that moves no pawn', () => {
    expect(days(run(7, 8, { intervalDays: 45 }))).toEqual([])
    expect(days({ ...run(2, 5), pawn: null })).toEqual([])
  })
})

describe('the board in words', () => {
  it('names the square and how far a queen is', () => {
    expect(pawnLabel(t, 'pt', 5)).toBe('Peão na 5ª casa. Faltam 3 para virar dama.')
    expect(pawnLabel(t, 'pt', 7)).toBe('Peão na 7ª casa. Falta 1 para virar dama.')
  })

  it('reads one file: the lesson, its pawn and its day', () => {
    const pawn = { lessonId: 'l', order: 6, title: 'Italiana', rank: 6 as PawnRank, litSquare: 7 as PawnRank, canWalk: true, due: true, nextReview: null, intervalDays: 6 }
    expect(pawnFileLabel(t, 'pt', pawn as never, now)).toBe('Lição 6, Italiana. Peão na 6ª casa. Faltam 2 para virar dama. Pode andar hoje.')
  })
})
