import type { Messages } from '@/i18n/messages'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { contactMail } from '@/lib/contact'
import { LinkedText } from './LinkedText'

// The small print at the end of a course's page: how it was written, where its numbers come from
// and how to report a mistake. It never says a person or a program checked the text: nothing in
// the data proves it course by course. How an author's course was written is for the author to say.
export function CourseColophon({
  course,
  byHouse,
  opening,
  t,
  className,
}: {
  course: string
  byHouse: boolean
  // Only opening lessons quote how often a move is played.
  opening: boolean
  t: Messages['legal']
  className?: string
}) {
  const report = (
    <a href={contactMail({ subject: format(t.mistake.subject, { course }) })} className="link-pen">
      {t.course.report}
    </a>
  )
  return (
    <p className={cn('max-w-[72ch] text-caption leading-relaxed text-ink-600', className)}>
      {byHouse && `${t.course.written} `}
      {byHouse && opening && `${t.course.numbers} `}
      <LinkedText text={t.course.mistake} links={{ report }} />
    </p>
  )
}
