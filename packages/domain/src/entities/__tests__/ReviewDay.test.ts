import { describe, expect, it } from 'vitest'
import { studyDayStart } from '../StudyDay'
import { countsAsReview, isEarlyPractice, isReviewDue, reviewDueFrom, schedulePractice, type SM2Result } from '../UserProgress'

// Instants written on the Brasília clock, whatever the machine's time zone.
const brasilia = (day: number, time: string) => new Date(`2026-12-${day}T${time}:00-03:00`)

const learnedAt = (now: Date): SM2Result => schedulePractice(null, 5, now).sm2Result
const redone = (learned: Date, again: Date) => schedulePractice(learnedAt(learned), 5, again)

describe('the review day (Brasília calendar)', () => {
  it('starts the study day at the Brasília midnight', () => {
    expect(studyDayStart(brasilia(14, '21:30'))).toEqual(brasilia(14, '00:00'))
    expect(studyDayStart(brasilia(14, '21:30'), 6)).toEqual(brasilia(20, '00:00'))
  })

  it('is due at any hour of its day: learned at 21h, there at 8h of the next day', () => {
    const { nextReview } = learnedAt(brasilia(14, '21:00'))
    expect(isReviewDue(nextReview, brasilia(14, '23:59'))).toBe(false)
    expect(isReviewDue(nextReview, brasilia(15, '08:00'))).toBe(true)
    expect(redone(brasilia(14, '21:00'), brasilia(15, '08:00'))).toMatchObject({ early: false, sm2Result: { interval: 6 } })
  })

  it('does not turn the day at 21h, when only the UTC date changes: 20h30 then 21h15 is still tomorrow', () => {
    expect(redone(brasilia(14, '20:30'), brasilia(14, '21:15'))).toMatchObject({ early: true, sm2Result: { interval: 1, repetitions: 1 } })
  })

  it('does not count a repetition 20 minutes later as a review because midnight passed: 23h50 then 0h10', () => {
    const { early, sm2Result } = redone(brasilia(14, '23:50'), brasilia(15, '00:10'))
    expect(early).toBe(true)
    expect(sm2Result).toMatchObject({ interval: 1, repetitions: 1 })
    // Not in the queue at 0h10 either, and back the same morning.
    expect(isReviewDue(sm2Result.nextReview, brasilia(15, '00:10'))).toBe(false)
    expect(isReviewDue(sm2Result.nextReview, brasilia(15, '09:00'))).toBe(true)
  })

  it('counts the 8 hours from the last practice, not only from the first', () => {
    const learned = learnedAt(brasilia(14, '10:00'))
    const rehearsed = schedulePractice(learned, 5, brasilia(14, '23:50')).sm2Result
    expect(schedulePractice(rehearsed, 5, brasilia(15, '00:10'))).toMatchObject({ early: true, sm2Result: { interval: 1 } })
    expect(schedulePractice(rehearsed, 5, brasilia(15, '08:00'))).toMatchObject({ early: false, sm2Result: { interval: 6 } })
  })

  it('counts as a review of the day only what had been learned and is due', () => {
    expect(countsAsReview(null, brasilia(14, '10:00'))).toBe(false)
    const learned = learnedAt(brasilia(14, '23:50'))
    expect(countsAsReview(learned, brasilia(14, '23:55'))).toBe(false)
    expect(countsAsReview(learned, brasilia(15, '00:10'))).toBe(false)
    expect(countsAsReview(learned, brasilia(15, '07:50'))).toBe(true)
  })

  it('brings a longer interval back from the first minute of its day', () => {
    const nextReview = reviewDueFrom(brasilia(14, '23:50'), 6)
    expect(nextReview).toEqual(brasilia(20, '00:00'))
    expect(isEarlyPractice({ easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview }, brasilia(19, '23:00'))).toBe(true)
    expect(isEarlyPractice({ easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview }, brasilia(20, '00:05'))).toBe(false)
  })
})
