import { getI18n } from '@/i18n/server'

// Shown while a Server Component awaits the API. Every data fetch is a network round trip
// to another service, so without this the browser sits on the previous screen with no
// feedback that anything is happening. Each route re-exports it as its loading.tsx; there is
// none at the root on purpose: it would wrap the landing page too, and behind a Suspense
// fallback the browser only shows the landing once the whole page has streamed in, instead of
// painting the hero as soon as it arrives.
export default async function Loading() {
  const { t } = await getI18n()
  return (
    <div className="flex-1 min-h-[60vh] flex flex-col items-center justify-center gap-4">
      <div
        className="w-10 h-10 rounded-full border-[3px] border-border-default border-t-brass animate-spin"
        role="status"
        aria-label={t.errors.loading.label}
      />
      <p className="text-ink-600 text-[17px] italic">{t.errors.loading.text}</p>
    </div>
  )
}
