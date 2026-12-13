import type { Locale } from './locales'

// One area of the interface in the three languages, side by side. Portuguese defines the keys;
// English and Spanish must have exactly the same ones (a missing or extra key does not compile).
export function defineMessages<T>(pt: T, translations: { en: T; es: T }): Record<Locale, T> {
  return { pt, ...translations }
}
