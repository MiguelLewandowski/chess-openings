'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { BookStage } from '@/components/course/BookStage'
import { PlayLesson } from '@/components/book/PlayLesson'
import { buttonClasses } from '@/components/ui'
import { redeemAccessCode, type RedeemOutcome } from '@/app/actions/access.actions'
import { useI18n } from '@/i18n/client'
import { CodeProblem } from './CodeProblem'

// Arriving with a code and an account, the course opens right away: the student already said what
// they wanted by following the link. The first thing they see after paying is the book.
export function OpenCourse({ code, email }: { code: string; email: string }) {
  const { t } = useI18n()
  const { redeem } = t.access
  const [outcome, setOutcome] = useState<RedeemOutcome | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    redeemAccessCode(code).then(setOutcome, () => setOutcome({ ok: false, code: 'UNKNOWN' }))
  }, [code])

  if (!outcome) {
    return (
      <p role="status" className="flex items-center gap-3 font-display text-sub text-ink-700">
        <Loader2 className="h-5 w-5 animate-spin motion-reduce:hidden" aria-hidden />
        {redeem.working}
      </p>
    )
  }
  if (!outcome.ok) return <CodeProblem reason={outcome.code} code={code} email={email} t={redeem} />

  const { book, author, action } = outcome.course
  return (
    <div role="status" className="ls-enter flex w-full justify-center">
      <BookStage book={book} author={author} by={t.book.by} title={outcome.already ? redeem.already : redeem.yours}>
        <Link href={action.href} className={buttonClasses({ size: 'name', className: 'mt-6 w-full sm:w-auto sm:min-w-72' })}>
          {action.lesson && book ? (
            <PlayLesson name={action.lesson} language={book.language}>
              {action.label}
            </PlayLesson>
          ) : (
            action.label
          )}
        </Link>
      </BookStage>
    </div>
  )
}
