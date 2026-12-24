'use client'

import { useState, useTransition } from 'react'
import { Check, Loader2 } from 'lucide-react'
import type { GamePlatform, PieceColor } from '@chess-openings/domain'
import { requestCourse } from '@/app/actions/course-request.actions'
import { buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'

type State = 'idle' | 'done' | 'failed'

/** The vote for a book the shelf does not have. */
export function CourseRequestButton({ family, color, platform }: { family: string; color: PieceColor; platform: GamePlatform }) {
  const text = useI18n().t.diagnosis.next
  const [state, setState] = useState<State>('idle')
  const [pending, startTransition] = useTransition()

  if (state === 'done') {
    return (
      <p role="status" className="flex items-center gap-2 text-caption font-semibold text-ink-900">
        <Check className="w-4 h-4 text-success-strong" aria-hidden />
        {text.done}
      </p>
    )
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <button
        type="button"
        disabled={pending}
        className={buttonClasses({ variant: 'ghost', size: 'sm', className: '-ml-3' })}
        onClick={() =>
          startTransition(async () => {
            const result = await requestCourse({ family, color, platform })
            setState(result.ok ? 'done' : 'failed')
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
