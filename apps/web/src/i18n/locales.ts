import type { Language } from '@chess-openings/domain'

// The languages of the interface. Same codes as the course language in the domain, so a
// course "in the student's language" is a plain comparison.
export type Locale = Language

export const LOCALES: readonly Locale[] = ['pt', 'en', 'es']

// Portuguese is the original language of the app and the fallback for anything else.
export const DEFAULT_LOCALE: Locale = 'pt'

// Same name next-intl and the Pages Router use, so a future switch keeps the visitors' choice.
export const LOCALE_COOKIE = 'NEXT_LOCALE'
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

// Set by the proxy on every request; Server Components read the locale from here.
export const LOCALE_HEADER = 'x-locale'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

// BCP 47 tag for <html lang> and for Intl (dates, numbers). Spanish is the neutral Latin
// American one.
export const LOCALE_TAG: Record<Locale, string> = { pt: 'pt-BR', en: 'en', es: 'es-419' }

// Open Graph wants language_TERRITORY.
export const OG_LOCALE: Record<Locale, string> = { pt: 'pt_BR', en: 'en_US', es: 'es_LA' }

// Each language written in itself, as Lichess and Duolingo list them.
export const LOCALE_NAME: Record<Locale, string> = { pt: 'Português', en: 'English', es: 'Español' }
