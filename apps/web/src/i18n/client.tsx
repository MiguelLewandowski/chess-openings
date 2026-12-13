'use client'

import { createContext, useContext } from 'react'
import type { Locale } from './locales'
import type { Messages } from './messages'

interface I18nValue {
  locale: Locale
  t: Messages
}

const I18nContext = createContext<I18nValue | null>(null)

// The root layout passes the messages of the request's language down to the Client Components.
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: React.ReactNode }) {
  return <I18nContext.Provider value={{ locale, t: messages }}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n needs the I18nProvider of the root layout.')
  return value
}
