'use client'

import { useState, useTransition, type MouseEvent, type ReactNode } from 'react'
import { guestAction } from '@/app/actions/auth.actions'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { answerOr } from '@/lib/server-action'

// Around the landing's lesson, whose end screen is the app's own and leads on with an ordinary
// link. Here a plain click on that link enters as a guest, straight into the lesson, instead of
// stopping at the login page the address names. Any other click (new tab) is left to the browser.
export function GuestDoor({
  href,
  door,
  children,
}: {
  href: string
  // The lesson the link enters; none, and the link stays an ordinary one.
  door: string | null
  children: ReactNode
}) {
  const { t } = useI18n()
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  const enter = (event: MouseEvent) => {
    if (!door || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = event.target instanceof Element ? event.target.closest('a') : null
    if (link?.getAttribute('href') !== href) return
    event.preventDefault()
    event.stopPropagation()
    if (isPending) return
    setError('')
    startTransition(async () => {
      const result = await answerOr(guestAction(door), { error: t.errors.noAnswer })
      if (result?.error) setError(result.error)
    })
  }

  return (
    <div onClickCapture={enter} aria-busy={isPending} className={cn(isPending && 'cursor-progress [&_a]:opacity-60')}>
      {children}
      {error && (
        <p role="alert" className="mt-2 text-center text-caption text-danger font-medium">
          {error}
        </p>
      )}
    </div>
  )
}
