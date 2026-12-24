import type { CourseAuthor as Author, Language } from '@chess-openings/domain'
import { CourseAuthor } from '@/components/course/CourseAuthor'
import { cn } from '@/lib/cn'
import type { Messages } from '@/i18n/messages'
import { BookOutcomes } from './BookOutcomes'

/** What the student takes from the course and who teaches it, side by side when there is room. */
export function BookAbout({ outcomes, author, language, t }: { outcomes: readonly string[]; author: Author | null; language: Language; t: Messages }) {
  const about = Boolean(author && (author.bio || author.links.length > 0))
  if (outcomes.length === 0 && !about) return null
  return (
    <div className={cn('grid gap-x-12 gap-y-7', outcomes.length > 0 && about && 'md:grid-cols-2')}>
      <BookOutcomes outcomes={outcomes} language={language} title={t.book.outcomes} />
      <CourseAuthor author={author} language={language} t={t.access.author} />
    </div>
  )
}
