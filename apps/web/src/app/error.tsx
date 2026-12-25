'use client'

// Route-level error boundary. Server Components call the API directly, so an API that is
// down or slow throws during render — without this the user gets Next's raw error screen
// with no way back.

import { MessageSheet } from '@/components/notebook/MessageSheet'
import { Button } from '@/components/ui'
import { usePageError } from '@/hooks/usePageError'
import { useI18n } from '@/i18n/client'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { t } = useI18n()
  usePageError(error)

  return (
    <MessageSheet title={t.errors.route.title} detail={t.errors.route.description}>
      <Button size="lg" onClick={reset} className="w-full sm:w-fit sm:min-w-[260px]">{t.errors.route.retry}</Button>
    </MessageSheet>
  )
}
