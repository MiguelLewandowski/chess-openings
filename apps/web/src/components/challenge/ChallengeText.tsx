'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import type { ChallengeRun } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { SeriesMarks } from './SeriesMarks'

// What the page answered to the last thing the student did.
export interface Spoken {
  // The word a won game is told with.
  title?: string
  said: string
  // The proof of a mate, under what the author says of it.
  proof?: string
  // The names of the squares the board marks, for the screen reader alone.
  where?: string
}

interface ChallengeTextProps {
  run: ChallengeRun
  ask: string
  // Said over the request: this one is asked for the second time.
  again: boolean
  takeFocus: boolean
  reply: Spoken | null
  // A quieter line: where the help is, or how many moves are left.
  children?: ReactNode
}

// The request, large and alone; an answer takes its place and the request goes above it, small.
export function ChallengeText({ run, ask, again, takeFocus, reply, children }: ChallengeTextProps) {
  const c = useI18n().t.challenge
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (takeFocus) heading.current?.focus({ preventScroll: true })
  }, [takeFocus])

  return (
    <>
      <SeriesMarks run={run} />
      {again && <p className="ls-kicker">{c.again}</p>}
      <h2 ref={heading} tabIndex={-1} className="ch-ask" data-past={reply ? '' : undefined}>
        {ask}
      </h2>
      <div role="status">
        {reply && (
          <div key={`${run.misses} ${reply.said}`} className="ls-enter">
            {reply.title && <p className="ch-mate">{reply.title}</p>}
            <p className="ch-reply">{reply.said}</p>
            {reply.proof && <p className="ls-aside">{reply.proof}</p>}
            {reply.where && <p className="sr-only">{reply.where}</p>}
          </div>
        )}
        {children}
      </div>
    </>
  )
}
