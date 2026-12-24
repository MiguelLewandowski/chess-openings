'use client'

import { createContext, useContext, useMemo } from 'react'
import type { Locale } from './locales'
import type { Messages } from './messages'

interface I18nValue {
  locale: Locale
  t: Messages
}

const I18nContext = createContext<I18nValue | null>(null)

// The messages of one language for the Client Components below, added to the ones a provider above
// already gave. Each route sends only the areas it reads (ClientMessages), and a test holds them to
// it, so the readers keep the whole type.
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Partial<Messages>; children: React.ReactNode }) {
  const above = useContext(I18nContext)
  const value = useMemo(() => ({ locale, t: { ...above?.t, ...messages } as Messages }), [above, locale, messages])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n needs the I18nProvider of the root layout.')
  return value
}
