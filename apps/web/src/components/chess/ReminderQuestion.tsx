'use client'

import { useState, useTransition } from 'react'
import { answerReminderQuestionAction } from '@/app/actions/reminders.actions'
import { Button } from '@/components/ui'
import type { Messages } from '@/i18n/messages'

// At the end of a lesson, once: does the student want the e-mail when the line comes back? Either
// answer is kept and the question never returns. Both weigh the same, so neither is suggested, and
// the answer takes the height of the question, so the page's main button stays where it was.
export function ReminderQuestion({ t }: { t: Messages['reminders']['question'] }) {
  const [said, setSaid] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const answer = (enabled: boolean) =>
    startTransition(async () => {
      const saved = await answerReminderQuestionAction(enabled).catch(() => false)
      setSaid(saved ? (enabled ? t.yesDone : t.noDone) : t.failed)
    })

  return (
    <div className="mt-1.5 flex min-h-[79px] sm:min-h-[69px] flex-wrap content-start items-center gap-x-3 gap-y-1 border-t border-paper-edge pt-2 text-caption leading-snug text-ink-600">
      <p role="status">{said ?? t.ask}</p>
      {!said && (
        <span className="flex gap-2">
          <Button size="sm" variant="secondary" className="h-11 sm:h-9" disabled={pending} onClick={() => answer(true)}>
            {t.yes}
          </Button>
          <Button size="sm" variant="secondary" className="h-11 sm:h-9" disabled={pending} onClick={() => answer(false)}>
            {t.no}
          </Button>
        </span>
      )}
    </div>
  )
}
