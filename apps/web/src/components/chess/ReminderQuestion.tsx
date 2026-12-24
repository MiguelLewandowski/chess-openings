'use client'

import { useState, useTransition } from 'react'
import { answerReminderQuestionAction } from '@/app/actions/reminders.actions'
import { Button } from '@/components/ui'
import type { Messages } from '@/i18n/messages'

// At the end of a lesson, once: does the student want the e-mail when the line comes back? Either
// answer is kept and the question never returns. The way on stays the page's only main button.
export function ReminderQuestion({ t }: { t: Messages['reminders']['question'] }) {
  const [said, setSaid] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const answer = (enabled: boolean) =>
    startTransition(async () => {
      const saved = await answerReminderQuestionAction(enabled).catch(() => false)
      setSaid(saved ? (enabled ? t.yesDone : t.noDone) : t.failed)
    })

  return (
    <div className="mt-2 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-t border-paper-edge pt-2 text-caption leading-snug text-ink-600">
      <p role="status">{said ?? t.ask}</p>
      {!said && (
        <span className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => answer(true)}>
            {t.yes}
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => answer(false)}>
            {t.no}
          </Button>
        </span>
      )}
    </div>
  )
}
