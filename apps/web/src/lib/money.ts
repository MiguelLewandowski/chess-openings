import { LOCALE_TAG, type Locale } from '@/i18n/locales'

// "US$ 20" and "$20.50": cents only when there are any.
export function formatMoney(locale: Locale, cents: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE_TAG[locale], { style: 'currency', currency, trailingZeroDisplay: 'stripIfInteger' }).format(cents / 100)
}

// What was typed in a price field, in cents. Comma or point for the cents; anything else is no price:
// "1.000" could be a thousand or one.
export function centsOf(typed: string): number | null {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(typed.trim())
  return match && Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

export const typedAmount = (cents: number | null | undefined): string => (cents == null ? '' : (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2))
