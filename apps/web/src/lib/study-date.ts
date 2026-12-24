import { REMINDER_TIME_ZONE } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import { formatDate } from '@/i18n/format'

// A date as the student lived it: the study day turns at midnight in Brasília, wherever the page
// is written (the server runs in UTC) and wherever it is read.
export function formatStudyDate(locale: Locale, date: Date | string, options: Intl.DateTimeFormatOptions): string {
  return formatDate(locale, date, { ...options, timeZone: REMINDER_TIME_ZONE })
}

// "quarta-feira, 23 de dezembro": the line on top of the page of today.
export function studyDayTitle(locale: Locale, now: Date): string {
  return formatStudyDate(locale, now, { weekday: 'long', day: 'numeric', month: 'long' })
}
