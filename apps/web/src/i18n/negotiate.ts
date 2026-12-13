import { DEFAULT_LOCALE, isLocale, LOCALES, type Locale } from './locales'

export function splitLocalePrefix(pathname: string): { locale: Locale | null; pathname: string } {
  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname)
  if (match && isLocale(match[1])) return { locale: match[1], pathname: match[2] ?? '/' }
  return { locale: null, pathname }
}

export interface RouteDecision {
  // rewrite: serve the page under the prefix, keeping the address (/en/diagnostico).
  // redirect: /pt/... goes to the address without prefix, Portuguese being the default.
  // next: no prefix; the language is the saved choice, or Portuguese.
  kind: 'rewrite' | 'redirect' | 'next'
  pathname: string
  locale: Locale
  setCookie: boolean
}

// The prefix chooses the language and is remembered in the cookie, so a link like
// https://.../en keeps the visitor in English on the next pages, which have no prefix.
// The browser language (Accept-Language) is deliberately ignored: the root is always
// Portuguese, the language of most courses, and only /en, /es or the switcher change it. An
// English browser used to get the menu in English around Portuguese courses.
export function routeRequest(request: { pathname: string; cookie: string | undefined }): RouteDecision {
  const { locale: prefixed, pathname } = splitLocalePrefix(request.pathname)
  if (prefixed) {
    return {
      kind: prefixed === DEFAULT_LOCALE ? 'redirect' : 'rewrite',
      pathname,
      locale: prefixed,
      setCookie: request.cookie !== prefixed,
    }
  }
  const locale = isLocale(request.cookie) ? request.cookie : DEFAULT_LOCALE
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
