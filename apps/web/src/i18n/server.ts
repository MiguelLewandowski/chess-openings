import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { PATHNAME_HEADER } from '@/lib/request-path'
import { isLocale, LOCALE_COOKIE, LOCALE_HEADER, type Locale } from './locales'
import { negotiateLocale } from './negotiate'
import { messagesFor, type Messages } from './messages'

// The proxy sets the header on every page request; the cookie and the browser language are
// the fallback for a request it did not see.
export const getLocale = cache(async (): Promise<Locale> => {
  const requestHeaders = await headers()
  const fromProxy = requestHeaders.get(LOCALE_HEADER)
  if (isLocale(fromProxy)) return fromProxy
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value
  return isLocale(saved) ? saved : negotiateLocale(requestHeaders.get('accept-language'))
})

export async function getI18n(): Promise<{ locale: Locale; t: Messages }> {
  const locale = await getLocale()
  return { locale, t: messagesFor(locale) }
}

// The page path without the language prefix, as the proxy saw it.
export async function getPathname(): Promise<string> {
  return (await headers()).get(PATHNAME_HEADER) ?? '/'
}
