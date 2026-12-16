'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Check, Loader2 } from 'lucide-react'
import type { GamePlatform, PieceColor } from '@chess-openings/domain'
import { requestCourse } from '@/app/actions/course-request.actions'
import { buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'

type State = 'idle' | 'notify' | 'anonymous' | 'failed'

export function CourseRequestButton({
  family,
  color,
  platform,
  returnPath,
  primary,
}: {
  family: string
  color: PieceColor
  platform: GamePlatform
  // Where the sign-up brings the visitor back to (this diagnosis).
  returnPath: string
  // The main action of the box unless a related course is offered above it.
  primary: boolean
}) {
  const text = useI18n().t.diagnosis.noCourse
  const [state, setState] = useState<State>('idle')
  const [pending, startTransition] = useTransition()

  if (state === 'notify' || state === 'anonymous') {
    return (
      <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption font-semibold text-ink-900">
        <Check className="w-4 h-4 text-success-strong" aria-hidden />
        {state === 'notify' ? text.done : text.doneGuest}
        {state === 'anonymous' && (
          <Link
            href={`/register?next=${encodeURIComponent(returnPath)}`}
            className="font-semibold text-accent underline underline-offset-4 hover:no-underline"
          >
            {text.guestCta}
          </Link>
        )}
      </p>
    )
  }

  return (
    <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
      <button
        type="button"
        disabled={pending}
        className={buttonClasses({ variant: primary ? 'primary' : 'secondary' })}
        onClick={() =>
          startTransition(async () => {
            const result = await requestCourse({ family, color, platform })
            setState(result.ok ? (result.notify ? 'notify' : 'anonymous') : 'failed')
          })
        }
      >
        {pending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
        {pending ? text.sending : text.want}
      </button>
      {state === 'failed' && (
        <p role="alert" className="text-caption text-danger">
          {text.failed}
        </p>
      )}
    </div>
  )
}
