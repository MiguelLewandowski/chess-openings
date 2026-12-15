'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { changeRemindersByLinkAction } from '@/app/actions/reminders.actions'
import { FormError, FormNote, submitClasses } from '@/components/auth/AuthScreen'
import { useI18n } from '@/i18n/client'
import type { ReminderLinkOutcome } from '@/lib/study-reminders'

type Status = ReminderLinkOutcome | 'working'

export function UnsubscribeCard({ token }: { token: string }) {
  const { t: messages } = useI18n()
  const t = messages.reminders.unsubscribe
  const [status, setStatus] = useState<Status>(token ? 'working' : 'invalid')
  const [wanted, setWanted] = useState(false)
  const started = useRef(false)

  // Runs once per page view (the ref survives React's double effect in development). Done in the
  // browser, not while rendering on the server: a link scanner that only fetches the page does
  // not turn anyone's reminders off.
  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    void changeRemindersByLinkAction(token, false).then(setStatus)
  }, [token])

  const change = (enabled: boolean) => {
    setWanted(enabled)
    setStatus('working')
    void changeRemindersByLinkAction(token, enabled).then(setStatus)
  }

  if (status === 'working') {
    return (
      <p className="flex items-center gap-2 text-ink-600 text-[15px]" role="status">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
        {t.working}
      </p>
    )
  }

  if (status === 'invalid') {
    return (
      <>
        <FormError message={t.invalid} />
        <Link href="/profile" className={submitClasses}>
          {t.openProfile}
        </Link>
      </>
    )
  }

  if (status === 'failed') {
    return (
      <>
        <FormError message={t.failed} />
        <button type="button" onClick={() => change(wanted)} className={submitClasses}>
          {t.retry}
        </button>
      </>
    )
  }

  const off = status === 'off'
  return (
    <>
      <div role="status">
        <FormNote>{off ? t.off : t.on}</FormNote>
      </div>
      {off ? (
        <button type="button" onClick={() => change(true)} className={submitClasses}>
          {t.resubscribe}
        </button>
      ) : (
        <Link href="/painel" className={submitClasses}>
          {t.goToApp}
        </Link>
      )}
    </>
  )
}
