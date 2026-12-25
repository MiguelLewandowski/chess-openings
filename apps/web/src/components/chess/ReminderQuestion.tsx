'use client'

import { useState, useTransition } from 'react'
import { answerReminderQuestionAction } from '@/app/actions/reminders.actions'
import type { Messages } from '@/i18n/messages'

// At the end of a lesson, once: does the student want the e-mail when the line comes back? Either
// answer is kept and the question never returns.
export function ReminderQuestion({ t }: { t: Messages['reminders']['question'] }) {
  const [said, setSaid] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const answer = (enabled: boolean) =>
    startTransition(async () => {
      const saved = await answerReminderQuestionAction(enabled).catch(() => false)
      setSaid(saved ? (enabled ? t.yesDone : t.noDone) : t.failed)
    })

  return (
    <>
      <p role="status" className="ls-ask">
        {said ?? t.ask}
      </p>
      {!said && (
        <>
          <button type="button" className="ls-link" disabled={pending} onClick={() => answer(true)}>
            {t.yes}
          </button>
          <button type="button" className="ls-link" data-soft disabled={pending} onClick={() => answer(false)}>
            {t.no}
          </button>
        </>
      )}
    </>
  )
}
