import { LOCALE_TAG, type Locale } from './locales'

export type FormatValues = Record<string, string | number>

// Fills "{name}" slots. A slot without a value stays as written, so it shows up in review
// instead of turning into "undefined".
export function format(template: string, values: FormatValues): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot))
}

export interface PluralForms {
  one: string
  other: string
}

export function formatNumber(locale: Locale, value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(LOCALE_TAG[locale], options).format(value)
}

// "1 lição" / "2 lições": the form by the plural rules of the language, with {count} written
// the way the language writes numbers.
export function plural(locale: Locale, count: number, forms: PluralForms, values: FormatValues = {}): string {
  // CLDR puts 0 with 1 in Portuguese ("0 lição"); Brazilians write "0 lições", like en and es.
  const rule = count === 0 ? 'other' : new Intl.PluralRules(LOCALE_TAG[locale]).select(count)
  return format(rule === 'one' ? forms.one : forms.other, { ...values, count: formatNumber(locale, count) })
}

// The server runs in UTC, so a date with no time zone changes day at 9 pm in Brazil: the caller says
// which one it means (see lib/study-date for the student's day).
export type DateOptions = Intl.DateTimeFormatOptions & { timeZone: string }

export function formatDate(locale: Locale, date: Date | string, options: DateOptions): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], options).format(typeof date === 'string' ? new Date(date) : date)
}

/** A day of the calendar (YYYY-MM-DD), the same one wherever it is read. */
export function formatDay(locale: Locale, day: string): string {
  return formatDate(locale, `${day}T12:00:00Z`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}
