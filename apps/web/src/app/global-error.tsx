'use client'

// Last-resort boundary for errors thrown in the root layout itself, where `error.tsx`
// never renders. It replaces the whole document, so it must ship its own <html>/<body>
// and cannot rely on the app's styles being mounted.

import { useEffect, useSyncExternalStore } from 'react'
import { errors } from '@/i18n/messages/errors'
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALE_TAG, isLocale, type Locale } from '@/i18n/locales'
import { negotiateLocale } from '@/i18n/negotiate'

// Without the root layout there is no I18nProvider: the language comes from the cookie the
// proxy saved, or from the browser.
function browserLocale(): Locale {
  const saved = document.cookie
    .split('; ')
    .find((pair) => pair.startsWith(`${LOCALE_COOKIE}=`))
    ?.split('=')[1]
  return isLocale(saved) ? saved : negotiateLocale(navigator.languages.join(','))
}

const subscribe = () => () => {}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const locale = useSyncExternalStore(subscribe, browserLocale, () => DEFAULT_LOCALE)
  const t = errors[locale].global

  useEffect(() => {
    console.error('Global error:', error)
  }, [error])

  return (
    <html lang={LOCALE_TAG[locale]}>
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#F6F0E4', color: '#1A1814' }}>
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            padding: '24px',
            textAlign: 'center',
          }}
        >
          <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>{t.title}</h1>
          <p style={{ color: '#655E53', maxWidth: '420px', margin: 0, lineHeight: 1.6 }}>
            {t.description}
          </p>
          <button
            onClick={reset}
            style={{
              height: '40px',
              padding: '0 20px',
              border: 'none',
              borderRadius: '8px',
              background: '#0C7052',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.retry}
          </button>
        </div>
      </body>
    </html>
  )
}
