'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { buttonClasses } from '@/components/ui'
import { redeemAccessCode, type RedeemOutcome } from '@/app/actions/access.actions'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

// Arriving with a code (the creator's link, or back from sign-up), it redeems right away: the
// student already said what they wanted by clicking the link. Without one, it asks for it.
export function RedeemForm({ initialCode }: { initialCode: string }) {
  const { redeem, unlock } = useI18n().t.access
  const [code, setCode] = useState(initialCode)
  const [outcome, setOutcome] = useState<RedeemOutcome | null>(null)
  const [pending, startTransition] = useTransition()
  const started = useRef(false)

  const run = (value: string) =>
    startTransition(async () => {
      setOutcome(await redeemAccessCode(value))
    })

  useEffect(() => {
    if (!initialCode || started.current) return
    started.current = true
    run(initialCode)
  }, [initialCode])

  if (outcome?.ok) {
    return (
      <div role="status">
        <p className="rounded-[8px] bg-success-soft px-4 py-3 text-caption font-semibold text-success-strong">{format(unlock.done, { course: outcome.courseName })}</p>
        <Link href={`/openings/${encodeURIComponent(outcome.course)}`} className={buttonClasses({ variant: 'primary', className: 'mt-5 w-full' })}>
          {redeem.goToCourse}
        </Link>
      </div>
    )
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        run(code)
      }}
    >
      <label htmlFor="redeem-code" className="block text-caption font-semibold text-ink-700 mb-1.5">
        {unlock.codeLabel}
      </label>
      <input
        id="redeem-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder={unlock.codePlaceholder}
        aria-invalid={outcome && !outcome.ok ? true : undefined}
        aria-describedby={outcome && !outcome.ok ? 'redeem-error' : undefined}
        className="h-11 w-full rounded-[8px] border border-border-default bg-surface-app px-4 font-mono text-caption tracking-wide text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
      />
      {outcome && !outcome.ok && (
        <p id="redeem-error" role="alert" className="mt-2 text-caption font-medium text-danger">
          {outcome.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={buttonClasses({ variant: 'primary', className: 'mt-4 w-full' })}>
        {pending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {redeem.working}
          </>
        ) : (
          unlock.submit
        )}
      </button>
    </form>
  )
}
