import type { Language } from '@chess-openings/domain'
import { plural } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import type { DueReview } from './api-client'
import { reviewHref } from './today-plan'

// Where the end of a run leads.
export interface WayOn {
  url: string
  label: string
}

interface AfterLesson {
  next: { id: string } | undefined
  // How many lessons the course keeps closed when `next` is one of them (see afterFreeLesson).
  shut: number
  // What is still due today, after this run.
  queue: { next: DueReview | null; left: number }
  locale: Language
  t: Messages
}

// The next lesson, never one the student cannot open: the way on is then the day's reviews and,
// once they are done, today's page. Null after the last lesson of a course.
export function wayOnToNextLesson({ next, shut, queue, locale, t }: AfterLesson): WayOn | null {
  if (!next) return null
  if (shut === 0) return { url: `/lessons/${next.id}`, label: t.lesson.nextLesson }
  if (queue.next) return { url: reviewHref(queue.next), label: plural(locale, queue.left, t.lesson.reader.nextReview) }
  return { url: '/painel', label: t.lesson.reader.backToToday }
}
