import type { ReactNode } from 'react'
import type { CourseAuthor } from '@chess-openings/domain'
import { BookCover } from '@/components/notebook'
import { MoveText } from '@/components/chess/MoveText'
import { format } from '@/i18n/format'
import type { BookOfferView } from '@/lib/book-offer'
import { cn } from '@/lib/cn'
import type { CourseFact } from '@/lib/course-facts'

/**
 * The title page of a course, with and without an account: the cover, who teaches it, what the book
 * promises, whom it is for, one button (`children`) and, when the course is sold, its slip (`sale`).
 */
export function BookOpening({
  book,
  promise,
  moves,
  facts,
  author,
  by,
  sale,
  grand = false,
  children,
}: {
  book: BookOfferView
  promise: string
  // The cover's line; null when it says nothing (an endgame, the tutorial).
  moves: string | null
  // Only for who is still choosing.
  facts: CourseFact[]
  // Null for a house course.
  author: CourseAuthor | null
  // "com {author}"
  by: string
  sale?: ReactNode
  // The cover larger and, on a phone, alone above the words: for who sees the book the first time.
  grand?: boolean
  children: ReactNode
}) {
  return (
    <header className="@container">
      <div
        className={cn(
          'grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-4 sm:grid-rows-[auto_1fr]',
          grand && 'max-sm:grid-cols-1 max-sm:justify-items-center',
          sale ? 'sm:gap-x-9 @4xl:grid-cols-[auto_minmax(0,1fr)_18.5rem]' : 'sm:gap-x-10',
        )}
      >
        <BookCover
          name={book.name}
          language={book.language}
          cloth={book.cloth}
          side={null}
          badge={null}
          board={book.board}
          lessons={book.lessons}
          className={cn('sm:row-span-2', grand && '[zoom:1.5] sm:[zoom:1.3]')}
        />
        <div className={cn('min-w-0', grand && 'max-sm:text-center')}>
          <h1 lang={book.language} className="font-display text-title font-medium leading-[1.06] tracking-[-0.02em] text-ink-900 [overflow-wrap:anywhere] sm:-mt-1 sm:text-display">
            {book.name}
            {book.subtitle && <span className="block text-body tracking-normal sm:text-title">{book.subtitle}</span>}
          </h1>
          {author && (
            <p className={cn('mt-2.5 flex items-center gap-2.5 text-body leading-tight text-ink-900 sm:mt-3 sm:gap-3.5 sm:text-sub sm:leading-tight', grand && 'max-sm:justify-center')}>
              {author.photo && (
                // eslint-disable-next-line @next/next/no-img-element -- a data: address: there is nothing to optimize
                <img src={author.photo} alt="" width={48} height={48} className="h-9 w-9 shrink-0 rounded-[2px] border border-border-default object-cover sm:h-12 sm:w-12" />
              )}
              <span className="min-w-0 font-display font-semibold [overflow-wrap:anywhere]">{format(by, { author: author.name })}</span>
            </p>
          )}
          <p className="mt-2 text-body text-ink-700">
            {book.details}
            {moves && (
              <span className="moves ml-3 italic text-ink-600 max-sm:ml-0 max-sm:block">
                <MoveText text={moves} language={book.language} />
              </span>
            )}
          </p>
          {book.languageNotice && <p className="mt-1 text-body text-ink-600">{book.languageNotice}.</p>}
        </div>
        <div className={cn('sm:col-start-2', grand ? 'w-full' : 'col-span-2 sm:col-span-1')}>
          <p lang={book.language} className="max-w-[36rem] font-display text-sub leading-snug text-ink-900">
            {promise}
          </p>
          {facts.length > 0 && (
            <dl className="mt-3 grid max-w-[40rem] grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1 text-body leading-snug">
              {facts.map((fact) => (
                <div key={fact.label} className="contents">
                  <dt className="text-ink-600">{fact.label}</dt>
                  <dd lang={fact.inCourseLanguage ? book.language : undefined} className="text-ink-900">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-5">{children}</div>
        </div>
        {sale && <div className="col-span-2 mt-2 @4xl:col-span-1 @4xl:col-start-3 @4xl:row-span-2 @4xl:row-start-1 @4xl:mt-0">{sale}</div>}
      </div>
    </header>
  )
}
