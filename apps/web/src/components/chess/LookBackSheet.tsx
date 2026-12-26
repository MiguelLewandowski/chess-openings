'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, History } from 'lucide-react'
import { useI18n } from '@/i18n/client'
import { LessonSheet, type LessonPlace } from './LessonSheet'

// The page of something already done, over the one the student is at, which waits as it was. It says
// so on top, and the green button goes back. `spoken`: what a screen reader hears at each step.
export function LookBackSheet({ place, page, spoken, onBefore, onAfter, onReturn, children }: { place: LessonPlace; page: string; spoken: string; onBefore?: () => void; onAfter: () => void; onReturn: () => void; children: ReactNode }) {
  const m = useI18n().t.play.lookBack
  const heading = useRef<HTMLHeadingElement>(null)
  const words = useId()
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  return (
    <div className="contents" data-look-back>
      <LessonSheet
        place={place}
        page={page}
        foot={
          <>
            <button type="button" className="ls-button" data-square data-back disabled={!onBefore} onClick={onBefore} aria-label={m.before}>
              <ChevronLeft aria-hidden />
            </button>
            <button type="button" className="ls-button" data-square data-onward onClick={onAfter} aria-label={m.after}>
              <ChevronRight aria-hidden />
            </button>
            <button type="button" className="ls-button" data-go onClick={onReturn}>
              {m.back}
            </button>
          </>
        }
      >
        <h2 ref={heading} tabIndex={-1} aria-describedby={words} className="ls-looking">
          <History aria-hidden />
          {m.title}
        </h2>
        {children}
        <p id={words} className="sr-only" role="status">
          {spoken}
        </p>
      </LessonSheet>
    </div>
  )
}
