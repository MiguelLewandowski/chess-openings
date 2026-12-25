import type { Messages } from '@/i18n/messages'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { contactMail } from '@/lib/contact'
import { LinkedText } from './LinkedText'

// The small print at the end of a course's page: how it was written, where its numbers come from
// and how to report a mistake. Of a house course it never says a person or a program checked the
// text: nothing in the data proves it course by course. An author's course is published once the
// author approves it, so its line says so; a draft shows them that line, as what is still to come.
export function CourseColophon({
  course,
  author,
  draft = false,
  opening,
  t,
  className,
}: {
  course: string
  // Who teaches it; null for a course of the house.
  author: string | null
  draft?: boolean
  // Only opening lessons quote how often a move is played.
  opening: boolean
  t: Messages['legal']
  className?: string
}) {
  const written = author ? format(t.course.writtenWith, { author }) : t.course.written
  const report = (
    <a href={contactMail({ subject: format(t.mistake.subject, { course }) })} className="link-pen">
      {t.course.report}
    </a>
  )
  return (
    <p className={cn('max-w-[72ch] text-caption leading-relaxed text-ink-600', className)}>
      {author && draft ? `${format(t.course.toApprove, { line: written })} ` : `${written} `}
      {!author && opening && `${t.course.numbers} `}
      <LinkedText text={t.course.mistake} links={{ report }} />
    </p>
  )
}
