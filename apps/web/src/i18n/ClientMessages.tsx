import type { ReactNode } from 'react'
import { I18nProvider } from './client'
import type { Locale } from './locales'
import { messagesFor, type Messages } from './messages'
import { getLocale } from './server'

// The texts the Client Components below it read, by area. They travel inside every page, so each
// route sends its own and no more: the whole catalog is about 100 KB. The areas add to those of the
// layouts above. `client-areas.test.ts` fails, naming the file, when a route reads one it does not send.
export async function ClientMessages({ areas, locale, children }: { areas: (keyof Messages)[]; locale?: Locale; children: ReactNode }) {
  const spoken = locale ?? (await getLocale())
  const all = messagesFor(spoken)
  const messages = Object.fromEntries(areas.map((area) => [area, all[area]])) as Partial<Messages>
  return (
    <I18nProvider locale={spoken} messages={messages}>
      {children}
    </I18nProvider>
  )
}
