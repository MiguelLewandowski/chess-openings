'use client'

import { usePathname } from 'next/navigation'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { moveLabel } from '@/lib/coach-message'
import { reportMistakeMail } from '@/lib/report-mistake'
import { useGameStore } from '@/store/GameStore'
import { useCourseLanguage } from './CourseLanguage'

// Opens an e-mail with the course, the lesson and the move on the board already written.
export function ReportMistake({ course, lesson, className }: { course: string; lesson: string; className?: string }) {
  const current = useGameStore((s) => s.exerciseMoves.find((move) => move.id === s.currentNodeId))
  const courseLanguage = useCourseLanguage()
  const page = usePathname()
  const t = useI18n().t.legal.mistake
  const move = current ? moveLabel(current.san, current.fen, courseLanguage) : null

  return (
    <a
      href={reportMistakeMail({ course, lesson, move, page }, t)}
      className={cn('text-caption font-semibold text-ink-600 underline underline-offset-4 hover:text-ink-900', className)}
    >
      {t.link}
    </a>
  )
}
