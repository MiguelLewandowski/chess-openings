'use client'

import { useState } from 'react'
import { Button } from '@/components/ui'
import { tellBuyers } from '@/app/actions/checkout-admin.actions'
import { useI18n } from '@/i18n/client'
import { plural } from '@/i18n/format'
import type { TellStep } from '@/lib/money-back'
import { useAnswer } from './use-answer'

// The e-mail to who bought the course in its presale: how many get it is read before the second press.
export function TellBuyers({ course, step, count }: { course: string; step: TellStep; count: number }) {
  const { t, locale } = useI18n()
  const text = t.checkoutAdmin.arrival
  const [asking, setAsking] = useState(false)
  const { run, pending, feedback } = useAnswer()

  if (!asking) {
    return (
      <div className="mt-3 space-y-3">
        <Button type="button" variant={step === 'send' ? 'primary' : 'secondary'} size="sm" disabled={pending} onClick={() => setAsking(true)}>
          {text.actions[step]}
        </Button>
        {feedback}
      </div>
    )
  }
  return (
    <div className="mt-3 space-y-3 rounded-[6px] border border-border-strong p-4" role="group" aria-label={text.actions[step]}>
      <p className="text-body text-ink-900">{plural(locale, count, step === 'again' ? text.confirmAgain : text.confirm)}</p>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const result = await tellBuyers(course, step === 'again')
              setAsking(false)
              return result
            })
          }
        >
          {plural(locale, count, text.yes)}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setAsking(false)}>
          {t.checkoutAdmin.presales.cancel}
        </Button>
      </div>
    </div>
  )
}
