import { brasiliaDay, studyDayStart, studyDaysBetween } from '@chess-openings/domain'
import { LOCALE_TAG, type Locale } from '@/i18n/locales'
import { formatDate } from '@/i18n/format'

export function percent(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 100)
}

// none: never studied · broken: missed a day · at-risk: studied yesterday, not yet today ·
// active: already studied today.
export type StreakStatus = 'none' | 'broken' | 'at-risk' | 'active'

export function streakStatus(streak: number, lastStudyDate: string | null, now: Date = new Date()): StreakStatus {
  if (!lastStudyDate) return 'none'
  if (streak === 0) return 'broken'
  return studyDaysBetween(new Date(lastStudyDate), now) === 0 ? 'active' : 'at-risk'
}

export interface WeekDay {
  label: string
  name: string
  studied: boolean
  // Saved by a streak freeze: inside the run, but not a study day.
  frozen: boolean
  isToday: boolean
  isFuture: boolean
}

// The current week (Brasília calendar, like the streak), Monday first, with the day names of the interface language. No daily
// history is stored, but the last run of study days is exact: `runLength` consecutive days
// ending on `lastStudyDate`, where the days a streak freeze saved (`frozenDays`, Brasília dates)
// sit inside the run without counting as studied.
export function weekActivity(
  lastStudyDate: string | null,
  runLength: number,
  locale: Locale,
  now: Date = new Date(),
  frozenDays: readonly string[] = [],
): WeekDay[] {
  // Midday of the Brasília day: the same date in UTC, whatever the server's time zone.
  const midday = (daysAhead: number) => new Date(studyDayStart(now, daysAhead).getTime() + 12 * 3_600_000)
  const mondayOffset = (midday(0).getUTCDay() + 6) % 7
  const last = lastStudyDate ? new Date(lastStudyDate) : null

  // Walk back from the last study day: a frozen day is passed over, every other one is studied.
  const studiedDays = new Set<string>()
  const savedDays = new Set<string>()
  if (last) {
    let left = runLength
    for (let back = 0; left > 0 && back < runLength + frozenDays.length + 1; back++) {
      const key = brasiliaDay(new Date(last.getTime() - back * 86_400_000))
      if (frozenDays.includes(key)) savedDays.add(key)
      else {
        studiedDays.add(key)
        left--
      }
    }
  }

  return Array.from({ length: 7 }, (_, index) => {
    const day = midday(index - mondayOffset)
    const daysBeforeLast = last ? studyDaysBetween(day, last) : -1
    const key = brasiliaDay(day)

    return {
      label: formatDate(locale, day, { weekday: 'narrow', timeZone: 'UTC' }),
      name: formatDate(locale, day, { weekday: 'long', timeZone: 'UTC' }),
      studied: daysBeforeLast >= 0 && studiedDays.has(key),
      frozen: daysBeforeLast >= 0 && savedDays.has(key),
      isToday: index === mondayOffset,
      isFuture: index > mondayOffset,
    }
  })
}

export type LevelTier = 'beginner' | 'apprentice' | 'practitioner' | 'strategist' | 'master'

const LEVEL_TIERS: { from: number; tier: LevelTier }[] = [
  { from: 15, tier: 'master' },
  { from: 10, tier: 'strategist' },
  { from: 6, tier: 'practitioner' },
  { from: 3, tier: 'apprentice' },
  { from: 1, tier: 'beginner' },
]

// The title of a level, from the interface messages (`t.profile.levels`).
export function levelTitle(level: number, titles: Record<LevelTier, string>): string {
  return titles[LEVEL_TIERS.find((each) => level >= each.from)?.tier ?? 'beginner']
}

// A style tag of an opening by the interface messages (`t.profile.styleTags`); an unknown tag
// is shown as stored.
export function styleTagLabel(tag: string, labels: Record<string, string>): string {
  return labels[tag] ?? tag
}

// Imported lesson titles repeat the opening ("Abertura Inglesa: Básico da abertura"); next to
// the opening name that prefix is noise.
export function lessonShortTitle(lessonTitle: string, openingName: string): string {
  const prefix = `${openingName}:`
  return lessonTitle.startsWith(prefix) ? lessonTitle.slice(prefix.length).trim() : lessonTitle
}

// "hoje", "amanhã", "em 4 dias" (and "today"/"hoy"...): Intl says it the way each language does.
// The locale defaults to Portuguese for callers not yet passing the interface language.
export function formatNextReview(date: string, locale: Locale = 'pt', now: Date = new Date()): string {
  const days = Math.max(0, studyDaysBetween(now, new Date(date)))
  return new Intl.RelativeTimeFormat(LOCALE_TAG[locale], { numeric: 'auto' }).format(days, 'day')
}

// "setembro de 2026", "September 2026", "septiembre de 2026": month and year as each language
// writes them mid-sentence.
export function formatMemberSince(date: string, locale: Locale): string {
  return formatDate(locale, date, { month: 'long', year: 'numeric' })
}
