import { brasiliaDay } from './StudyReminder'

// The habit (streak, daily XP, streak freezes) runs on the Brasília calendar, like the study
// reminder: "today" for a student in Brazil turns at their midnight, not at 21h when UTC does.
// The server's own time zone plays no part.

const DAY_MS = 24 * 60 * 60 * 1000
const dayNumber = (day: string): number => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS)
// Brasília has kept UTC-3 all year since daylight saving time ended there in 2019.
const BRASILIA_MIDNIGHT_UTC_MS = 3 * 60 * 60 * 1000
const dayString = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10)

export function studyDaysBetween(from: Date, to: Date): number {
  return dayNumber(brasiliaDay(to)) - dayNumber(brasiliaDay(from))
}

// The instant the Brasília day of `date` starts, or the day `daysAhead` days after it.
export function studyDayStart(date: Date, daysAhead = 0): Date {
  return new Date((dayNumber(brasiliaDay(date)) + daysAhead) * DAY_MS + BRASILIA_MIDNIGHT_UTC_MS)
}

// The Brasília days strictly between the two instants (the days without study).
export function studyDaysMissed(from: Date, to: Date): string[] {
  const first = dayNumber(brasiliaDay(from)) + 1
  const last = dayNumber(brasiliaDay(to)) - 1
  const days: string[] = []
  for (let n = first; n <= last; n++) days.push(dayString(n))
  return days
}
