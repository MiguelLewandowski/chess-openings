import { INITIAL_SM2_STATE, MATURE_INTERVAL_DAYS, applySM2 } from '@chess-openings/domain'
import { format, formatNumber, plural, type PluralForms } from '@/i18n/format'
import { LOCALE_TAG, type Locale } from '@/i18n/locales'

// The intervals (in days) a new line would get if every review scored `quality`. Runs the real
// SM-2 from the domain, so what the landing page promises is what the app does.
export function reviewSchedule(quality: number, reviews: number): number[] {
  const intervals: number[] = []
  let state = INITIAL_SM2_STATE
  for (let i = 0; i < reviews; i++) {
    state = applySM2(state, quality)
    intervals.push(state.interval)
  }
  return intervals
}

// How many reviews it takes for a line to be "mastered" (interval of three weeks or more),
// scoring `quality` every time; null when it never gets there (a failing score).
export function reviewsToMaster(quality: number, limit = 20): number | null {
  const index = reviewSchedule(quality, limit).findIndex((days) => days >= MATURE_INTERVAL_DAYS)
  return index < 0 ? null : index + 1
}

// `days` is the "{count} dia" / "{count} dias" pair of the interface language.
export function formatDays(count: number, locale: Locale, days: PluralForms): string {
  return plural(locale, count, days)
}

// "1, 6, 16 e 45 dias": a schedule as one short phrase, so it fits on a single line.
export function formatDayList(list: number[], locale: Locale, days: PluralForms): string {
  if (list.length === 1) return formatDays(list[0], locale, days)
  const numbers = list.map((count) => formatNumber(locale, count))
  return format(days.other, { count: new Intl.ListFormat(LOCALE_TAG[locale], { type: 'conjunction' }).format(numbers) })
}

// The calendar days of the reviews: each interval counts from the review before, so 1, 6, 16
// and 45 days apart fall on days 1, 7, 23 and 68 after the lesson.
export function reviewDays(intervals: number[]): number[] {
  let day = 0
  return intervals.map((interval) => (day += interval))
}
