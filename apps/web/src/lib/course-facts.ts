import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'

export interface CourseFact {
  label: string
  value: string
  inCourseLanguage: boolean
}

// What someone choosing a course asks next to its promise: is it for me, how long does it take,
// who wrote it (a teacher is already named under the title).
export function courseFacts(
  { audience, minutesPerLesson, author }: { audience: string | null; minutesPerLesson: number | null; author: string | null },
  t: Messages['book']['facts'],
): CourseFact[] {
  return [
    audience && { label: t.audience, value: audience, inCourseLanguage: true },
    minutesPerLesson && { label: t.time, value: format(t.perLesson, { minutes: minutesPerLesson }), inCourseLanguage: false },
    !author && { label: t.author, value: t.house, inCourseLanguage: false },
  ].filter((fact): fact is CourseFact => Boolean(fact))
}

// How often the opponent plays the reply of a chapter, in the words of someone counting games.
export function frequencyWords(percent: number | undefined, t: Messages['book']['frequency']): string | null {
  if (percent === undefined) return null
  if (percent > 55) return format(t.inTen, { count: Math.round(percent / 10) })
  if (percent >= 45) return t.half
  if (percent < 3) return t.few
  const games = 100 / percent
  return format(t.oneIn, { count: games < 9.5 ? Math.round(games) : 5 * Math.round(games / 5) })
}
