'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, Lock } from 'lucide-react'
import { BuyCourse, type SaleOffer } from '@/components/course/BuyCourse'
import { buttonClasses } from '@/components/ui'
import { redeemAccessCode } from '@/app/actions/access.actions'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { BuyPlace } from '@/lib/buy-link'

interface UnlockCourseProps {
  // What the student sees under the title (the free sample, or why this lesson is closed).
  description: string
  // A guest or a visitor cannot redeem (the access would be lost with the cookie): they get a
  // link to create an account, which comes back to the redeem page.
  canRedeem: boolean
  // Where the author sells the course. Without an address there is only the code.
  offer?: SaleOffer | null
  place: BuyPlace
  // What the course brings, one line each.
  includes?: readonly string[]
  className?: string
}

// The block a paid course shows to whoever does not have it: the way to buy it, then the code.
export function UnlockCourse({ description, canRedeem, offer = null, place, includes = [], className }: UnlockCourseProps) {
  const { unlock, buy } = useI18n().t.access
  // One main button: buying, when the course is on sale.
  const codeButton = offer?.buyUrl ? 'secondary' : 'primary'
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [pending, startTransition] = useTransition()

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    startTransition(async () => {
      const result = await redeemAccessCode(code)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDone(format(unlock.done, { course: result.courseName }))
      router.refresh()
    })
  }

  return (
    <section
      aria-labelledby="unlock-course-title"
      className={`rounded-[14px] border border-accent/30 bg-surface-card shadow-sm p-5 sm:p-6 ${className ?? ''}`}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Lock className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 id="unlock-course-title" className="font-display font-semibold text-sub sm:text-title leading-tight text-ink-900">
            {unlock.title}
          </h2>
          <p className="mt-1 text-caption text-ink-700 leading-relaxed">{description}</p>
          {includes.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-body leading-snug text-ink-700">
              {includes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {!done && <BuyCourse offer={offer} place={place} t={buy} className="mt-5 border-b border-border-subtle pb-5" />}

      {done ? (
        <p role="status" className="mt-5 rounded-[8px] bg-success-soft px-4 py-3 text-caption font-semibold text-success-strong">
          {done}
        </p>
      ) : canRedeem ? (
        <form onSubmit={submit} className="mt-5">
          <label htmlFor="access-code" className="block text-caption font-semibold text-ink-700 mb-1.5">
            {unlock.codeLabel}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="access-code"
              name="code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder={unlock.codePlaceholder}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'access-code-error' : undefined}
              className="h-11 sm:h-10 w-full sm:max-w-[260px] rounded-[8px] border border-border-default bg-surface-app px-4 font-mono text-caption tracking-wide text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
            <button type="submit" disabled={pending} className={buttonClasses({ variant: codeButton })}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : unlock.submit}
            </button>
          </div>
          {error && (
            <p id="access-code-error" role="alert" className="mt-2 text-caption font-medium text-danger">
              {error}
            </p>
          )}
        </form>
      ) : (
        <div className="mt-5">
          <p className="text-caption text-ink-600">{unlock.guestHint}</p>
          <Link href={`/register?next=${encodeURIComponent('/resgatar')}`} className={buttonClasses({ variant: codeButton, className: 'mt-3' })}>
            {unlock.guestCta}
          </Link>
        </div>
      )}
    </section>
  )
}
