'use client'

import { useState } from 'react'
import type { PresaleTally } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { callOffPresale, retryReturns } from '@/app/actions/checkout-admin.actions'
import { useI18n } from '@/i18n/client'
import { plural } from '@/i18n/format'
import { formatMoney } from '@/lib/money'
import { useAnswer } from './use-answer'

// Gives back the money of a whole presale: the number and the total are read before the second press,
// and go with it, so what is returned is what was read.
export function CallOff({ course, waiting, currency }: { course: string; waiting: PresaleTally; currency: string }) {
  const { t, locale } = useI18n()
  const text = t.checkoutAdmin.presales
  const [asking, setAsking] = useState(false)
  const { run, pending, feedback } = useAnswer()
  const { count, total } = waiting

  if (!asking) {
    return (
      <div className="mt-3 space-y-3">
        <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => setAsking(true)}>
          {text.callOff}
        </Button>
        {feedback}
      </div>
    )
  }
  return (
    <div className="mt-3 space-y-3 rounded-[6px] border border-danger p-4" role="group" aria-label={text.callOff}>
      <p className="text-body text-ink-900">{count === 0 ? text.confirmNone : plural(locale, count, text.confirm, { total: formatMoney(locale, total, currency) })}</p>
      {count > 0 && <p className="text-caption text-ink-700">{text.fee}</p>}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const result = await callOffPresale(course, { count, total })
              setAsking(false)
              return result
            })
          }
        >
          {count === 0 ? text.yesNone : plural(locale, count, text.yes)}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setAsking(false)}>
          {text.cancel}
        </Button>
      </div>
    </div>
  )
}

export function RetryReturns() {
  const text = useI18n().t.checkoutAdmin.back
  const { run, pending, feedback } = useAnswer()
  return (
    <div className="mt-3 space-y-3">
      <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => run(retryReturns)}>
        {text.retry}
      </Button>
      {feedback}
    </div>
  )
}
