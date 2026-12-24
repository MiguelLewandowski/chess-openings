'use client'

import { createContext, use, useContext, useMemo } from 'react'
import type { Locale } from './locales'
import type { Messages } from './messages'

interface I18nValue {
  locale: Locale
  t: Messages
}

// `sent`: the areas this page carries. `t`: the same, with the net below under it.
const I18nContext = createContext<(I18nValue & { sent: Partial<Messages> }) | null>(null)

const catalogs = new Map<Locale, Promise<Messages>>()

// The whole catalog of a language, a file of its own that no page asks for on a good day.
function wholeCatalog(locale: Locale): Promise<Messages> {
  let catalog = catalogs.get(locale)
  if (!catalog) {
    catalog = import('./messages').then(({ messagesFor }) => messagesFor(locale))
    catalogs.set(locale, catalog)
  }
  return catalog
}

// Reading an area the page does not carry fetches the catalog and waits for it, instead of breaking
// the screen. It is a net, not the way in: client-areas.test.ts fails before it is ever needed.
function withNet(sent: Partial<Messages>, locale: Locale): Messages {
  return new Proxy(sent as Messages, {
    get(areas, area, receiver) {
      if (typeof area !== 'string' || area in areas) return Reflect.get(areas, area, receiver)
      console.error(`The page does not carry the texts of "${area}": add the area to its <ClientMessages>.`)
      // The texts are read while rendering, where `use` may be conditional.
      // eslint-disable-next-line react-hooks/rules-of-hooks
      return use(wholeCatalog(locale))[area as keyof Messages]
    },
  })
}

// The messages of one language for the Client Components below, added to the ones a provider above
// already gave. Each route sends only the areas it reads (ClientMessages).
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Partial<Messages>; children: React.ReactNode }) {
  const above = useContext(I18nContext)
  const value = useMemo(() => {
    // The areas above are of another language when a course speaks its own.
    const sent = above?.locale === locale ? { ...above.sent, ...messages } : messages
    return { locale, sent, t: withNet(sent, locale) }
  }, [above, locale, messages])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n needs the I18nProvider of the root layout.')
  return value
}
