'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { answerKnowsMovesAction } from '@/app/actions/trail.actions'
import { knowsMovesCookie } from '@/lib/trail'

// The "I do" answer: remembers it before leaving for the library, so the dashboard stops asking.
export function KnowsMovesLink({ userId, className, children }: { userId: string; className: string; children: ReactNode }) {
  return (
    <Link
      href="/openings"
      className={className}
      onClick={() => {
        document.cookie = knowsMovesCookie(userId)
        void answerKnowsMovesAction('library')
      }}
    >
      {children}
    </Link>
  )
}
