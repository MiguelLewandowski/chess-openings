import { INITIAL_SM2_STATE, PAWN_HOME, PAWN_QUEEN, applySM2, isQueen, squareAfter, studyDaysBetween, type ExerciseCompletion, type LessonPawn, type Notebook, type PawnRank, type SM2State, type TrailPawnRank } from '@chess-openings/domain'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type T = Messages['pawn']

// "amanhã", "in 3 days", "hoy": counted in Brasília days, like the review schedule.
export function whenBack(t: T, locale: Locale, date: string, now: Date = new Date()): string {
  const days = studyDaysBetween(now, new Date(date))
  if (days <= 0) return t.when.today
  if (days === 1) return t.when.tomorrow
  return plural(locale, days, t.when.inDays)
}

// The one count of a course: "2 damas, 5 a caminho"; empty while every pawn is at home.
export function countText({ queens, onTheWay }: Pick<Notebook['count'], 'queens' | 'onTheWay'>, t: T['count'], locale: Locale): string {
  return [queens > 0 && plural(locale, queens, t.queens), onTheWay > 0 && format(t.onTheWay, { count: formatNumber(locale, onTheWay) })].filter(Boolean).join(', ')
}

// The picture in words: where the pawn stands and how far it is from a queen.
export function pawnLabel(t: T, locale: Locale, rank: PawnRank): string {
  if (rank === PAWN_HOME) return t.square.home
  if (isQueen(rank)) return t.square.queen
  return plural(locale, PAWN_QUEEN - rank, t.square.onTheWay, { rank })
}

// The student's own pawn, on the beginner's trail.
export function trailPawnLabel(t: Messages, locale: Locale, rank: TrailPawnRank): string {
  if (rank === PAWN_HOME) return t.trail.pawn.home
  if (isQueen(rank)) return t.trail.pawn.queen
  return plural(locale, PAWN_QUEEN - rank, t.pawn.square.onTheWay, { rank })
}

// One file of a notebook's board for a screen reader: the lesson, its pawn and its day.
export function pawnFileLabel(t: T, locale: Locale, pawn: LessonPawn, now: Date = new Date()): string {
  const file = format(t.file, { order: pawn.order, title: pawn.title, square: pawnLabel(t, locale, pawn.rank) })
  const day = pawn.canWalk ? t.canWalk : pawn.due ? t.due : pawn.nextReview ? format(t.back, { when: whenBack(t, locale, pawn.nextReview, now) }) : null
  return day ? `${file} ${day}` : file
}

export interface PawnClosing {
  // A pawn that has just become a queen.
  promoted: boolean
  // What this run did to the pawn, in one line.
  headline: string
  // When the line comes back.
  back: string | null
}

// The end of a run told by its pawn, in words; the days of the squares ahead are pawnDates.
export function pawnClosing(t: T, locale: Locale, completion: ExerciseCompletion, now: Date = new Date()): PawnClosing | null {
  const { pawn, quality, nextReview } = completion
  if (!pawn) return null
  const { from, to, daysAway } = pawn
  const n = t.notes
  const promoted = isQueen(to) && from < to
  const back = nextReview ? format(t.back, { when: whenBack(t, locale, nextReview, now) }) : null
  const headline = promoted
    ? daysAway === null ? t.queen.already : plural(locale, daysAway, t.queen.remembered)
    : isQueen(to)
    ? quality < 3 ? t.queen.kept : daysAway === null ? t.queen.already : plural(locale, daysAway, t.queen.again)
    : from === PAWN_HOME ? n.leftHome : to > from ? n.walked : quality >= 3 && daysAway === null && to > 4 ? n.waits : n.held
  return { promoted, headline, back }
}

// The day the pawn can reach each square ahead if the line is remembered every time: the coming
// review's own date first, then the ones the schedule would set. A forecast, so the easiness is the
// standard one and every grade an even one.
export function pawnDates({ pawn, quality, intervalDays, nextReview }: ExerciseCompletion): { rank: PawnRank; date: Date }[] {
  if (!pawn || !nextReview || intervalDays === null) return []
  const dates: { rank: PawnRank; date: Date }[] = []
  let rank = pawn.to
  let day = new Date(nextReview)
  let sm2: SM2State = { ...INITIAL_SM2_STATE, interval: intervalDays, repetitions: quality < 3 ? 0 : intervalDays <= 1 ? 1 : 2 }
  while (!isQueen(rank)) {
    const next = squareAfter(rank, sm2.interval)
    if (next > rank) dates.push({ rank: next, date: day })
    rank = next
    const result = applySM2(sm2, 4, day)
    sm2 = result
    day = result.nextReview
  }
  return dates
}
