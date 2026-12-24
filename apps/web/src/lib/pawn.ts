import { PAWN_HOME, PAWN_QUEEN, isQueen, squareAfter, studyDaysBetween, type ExerciseCompletion, type LessonPawn, type Notebook, type PawnRank, type TrailPawnRank } from '@chess-openings/domain'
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
  // A pawn that has just become a queen: the scene of the big queen.
  promoted: boolean
  // What this run did to the pawn, in one line.
  headline: string
  notes: { rank: PawnRank; text: string; strong?: boolean }[]
  // When the line comes back, if no note says it.
  back: string | null
}

// The end of a run told by its pawn: what happened beside its square, and beside the squares
// ahead what it takes to reach them. The next one carries the date, when the coming review can
// take it there; the ones after say how long the line has to stay remembered.
export function pawnClosing(t: T, locale: Locale, completion: ExerciseCompletion, now: Date = new Date()): PawnClosing | null {
  const { pawn, quality, intervalDays, nextReview } = completion
  if (!pawn) return null
  const { from, to, daysAway } = pawn
  const n = t.notes
  const when = nextReview ? whenBack(t, locale, nextReview, now) : null
  const back = when ? format(t.lineBack, { when }) : null

  if (isQueen(to)) {
    const promoted = from < to
    const headline = promoted
      ? daysAway === null ? t.queen.already : plural(locale, daysAway, t.queen.remembered)
      : quality < 3 ? t.queen.kept : daysAway === null ? t.queen.already : plural(locale, daysAway, t.queen.again)
    return { promoted, headline, notes: [{ rank: to, text: headline, strong: true }], back }
  }

  const headline = from === PAWN_HOME ? n.leftHome : to > from ? n.walked : quality >= 3 && daysAway === null && to > 4 ? n.waits : n.held
  const notes: PawnClosing['notes'] = [{ rank: to, text: headline, strong: true }]
  const ahead: Partial<Record<PawnRank, string>> = { 6: n.nextDay, 7: n.weekLater, 8: n.queenHere }
  const next = (to + 1) as PawnRank
  const walksNext = when !== null && intervalDays !== null && squareAfter(to, intervalDays) > to
  if (to === 4) ahead[5] = n.withoutHelp
  else if (walksNext) ahead[next] = format(isQueen(next) ? n.queenIfRemembered : n.ifRemembered, { when })
  for (const [rank, text] of Object.entries(ahead)) if (Number(rank) > to) notes.push({ rank: Number(rank) as PawnRank, text })
  return { promoted: false, headline, notes, back: to !== 4 && walksNext ? null : back }
}
