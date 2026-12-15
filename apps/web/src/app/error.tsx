'use client'

// Route-level error boundary. Server Components call the API directly, so an API that is
// down or slow throws during render — without this the user gets Next's raw error screen
// with no way back.

import { useEffect } from 'react'
import Link from 'next/link'
import { Button, EmptyState, buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { t } = useI18n()
  useEffect(() => {
    console.error('Route error:', error)
  }, [error])

  return (
    <div className="flex-1 min-h-[60vh] flex items-center justify-center px-4">
      <div className="w-full max-w-lg rounded-[2px] bg-surface-card shadow-(--shadow-paper)">
      <EmptyState
        className="py-9! sm:px-8"
        title={t.errors.route.title}
        description={t.errors.route.description}
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button onClick={reset}>{t.errors.route.retry}</Button>
            <Link href="/profile" className={buttonClasses({ variant: 'secondary' })}>
              {t.errors.route.toProfile}
            </Link>
          </div>
        }
      />
      </div>
    </div>
  )
}
