import { DEFAULT_LOCALE, isLocale, LOCALES, type Locale } from './locales'

// The first language of the Accept-Language header that the app has, by weight. Regions do not
// matter ("es-AR" is Spanish); anything else falls back to Portuguese.
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE
  const ranked = acceptLanguage
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)).find(Boolean)
      const weight = q ? Number(q[1]) : 1
      return { language: tag.trim().toLowerCase().split('-')[0], weight: Number.isFinite(weight) ? weight : 0, index }
    })
    .filter((entry) => entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index)
  return ranked.map((entry) => entry.language).find(isLocale) ?? DEFAULT_LOCALE
}

export function splitLocalePrefix(pathname: string): { locale: Locale | null; pathname: string } {
  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname)
  if (match && isLocale(match[1])) return { locale: match[1], pathname: match[2] ?? '/' }
  return { locale: null, pathname }
}

export interface RouteDecision {
  // rewrite: serve the page under the prefix, keeping the address (/en/diagnostico).
  // redirect: /pt/... goes to the address without prefix, Portuguese being the default.
  // next: no prefix; the language comes from the saved choice or the browser.
  kind: 'rewrite' | 'redirect' | 'next'
  pathname: string
  locale: Locale
  setCookie: boolean
}

// The prefix chooses the language and is remembered in the cookie, so a link like
// https://.../en keeps the visitor in English on the next pages, which have no prefix.
export function routeRequest(request: {
  pathname: string
  cookie: string | undefined
  acceptLanguage: string | null
}): RouteDecision {
  const { locale: prefixed, pathname } = splitLocalePrefix(request.pathname)
  if (prefixed) {
    return {
      kind: prefixed === DEFAULT_LOCALE ? 'redirect' : 'rewrite',
      pathname,
      locale: prefixed,
      setCookie: request.cookie !== prefixed,
    }
  }
  const locale = isLocale(request.cookie) ? request.cookie : negotiateLocale(request.acceptLanguage)
  return { kind: 'next', pathname, locale, setCookie: false }
}

const withPrefix = (pathname: string, locale: Locale) => `/${locale}${pathname === '/' ? '' : pathname}`

// The public address of a page in a language (canonical and alternate links): Portuguese has
// no prefix.
export function localizedPath(pathname: string, locale: Locale): string {
  return locale === DEFAULT_LOCALE ? pathname : withPrefix(pathname, locale)
}

// Where the language switcher goes: always with a prefix (also /pt), so the proxy saves the
// choice in the cookie before showing the page.
export function switchLocalePath(currentPathname: string, locale: Locale): string {
  return withPrefix(splitLocalePrefix(currentPathname).pathname, locale)
}

export { LOCALES }
