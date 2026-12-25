'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { unsubscribeByLinkAction } from '@/app/actions/reminders.actions'
import { FormError, FormNote, submitClasses } from '@/components/auth/FormParts'
import { useI18n } from '@/i18n/client'
import { answerOr } from '@/lib/server-action'
import type { ReminderLinkOutcome } from '@/lib/study-reminders'

type Status = ReminderLinkOutcome | 'idle' | 'working'

const settingsLinkClasses = 'mt-3 block text-center text-caption font-semibold text-accent hover:underline underline-offset-4'

export function UnsubscribeCard({ token }: { token: string }) {
  const { t: messages } = useI18n()
  const t = messages.reminders.unsubscribe
  const [status, setStatus] = useState<Status>(token ? 'idle' : 'invalid')

  const stop = () => {
    setStatus('working')
    void answerOr(unsubscribeByLinkAction(token), 'failed' as const).then(setStatus)
  }

  if (status === 'invalid') {
    return (
      <>
        <FormError message={t.invalid} />
        <Link href="/ajustes" className={submitClasses}>
          {t.openSettings}
        </Link>
      </>
    )
  }

  if (status === 'off') {
    return (
      <div role="status">
        <FormNote>{t.off}</FormNote>
        <p className="text-ink-600 text-caption">{t.backOn}</p>
        <Link href="/ajustes" className={settingsLinkClasses}>
          {t.openSettings}
        </Link>
      </div>
    )
  }

  return (
    <>
      {status === 'failed' && <FormError message={t.failed} />}
      <button type="button" onClick={stop} disabled={status === 'working'} className={submitClasses}>
        {status === 'working' ? <Loader2 className="w-4 h-4 animate-spin" aria-label={t.working} /> : t.stop}
      </button>
    </>
  )
}
