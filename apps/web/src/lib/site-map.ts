import type { OpeningSummary } from '@chess-openings/domain'
import { DEFAULT_LOCALE, LOCALES, LOCALE_TAG } from '@/i18n/locales'
import { localizedPath } from '@/i18n/negotiate'

const PAGES = ['/', '/diagnostico', '/quiz'] as const

export interface SiteAddress {
  path: string
  // The same page in each language, by language tag.
  languages?: Record<string, string>
}

// What a search engine should find: the public pages, in the languages that have a book, and each
// book at one address, in the language it is written in. `repertoireOpen`: it is a page only once the
// games it is measured against are imported.
export function siteAddresses(catalog: readonly Pick<OpeningSummary, 'slug' | 'language'>[], repertoireOpen: boolean): SiteAddress[] {
  const languages = LOCALES.filter((locale) => locale === DEFAULT_LOCALE || catalog.some((course) => course.language === locale))
  const pages = [...PAGES, ...(repertoireOpen ? ['/repertorio'] : [])].flatMap((page) => {
    const versions = Object.fromEntries(languages.map((locale) => [LOCALE_TAG[locale], localizedPath(page, locale)]))
    return languages.map((locale) => ({ path: localizedPath(page, locale), languages: versions }))
  })
  return [...pages, ...catalog.map((course) => ({ path: localizedPath(`/openings/${course.slug}`, course.language) }))]
}
