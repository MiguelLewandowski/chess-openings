import type { ReactNode } from 'react'
import { BookCover } from '@/components/notebook'
import { MoveText } from '@/components/chess/MoveText'
import type { BookOfferView } from '@/lib/book-offer'
import type { CourseFact } from '@/lib/course-facts'

/**
 * The title page of a course, with and without an account: the cover, what the book promises, whom
 * it is for, and one button (`children`).
 */
export function BookOpening({
  book,
  promise,
  moves,
  facts,
  children,
}: {
  book: BookOfferView
  promise: string
  // The cover's line; null when it says nothing (an endgame, the tutorial).
  moves: string | null
  // Only for who is still choosing.
  facts: CourseFact[]
  children: ReactNode
}) {
  return (
    <header className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-4 sm:grid-rows-[auto_1fr] sm:gap-x-10">
      <BookCover
        name={book.name}
        language={book.language}
        cloth={book.cloth}
        side={null}
        badge={null}
        board={book.board}
        lessons={book.lessons}
        className="sm:row-span-2"
      />
      <div className="min-w-0">
        <h1 lang={book.language} className="font-display text-title font-medium leading-[1.06] tracking-[-0.02em] text-ink-900 [overflow-wrap:anywhere] sm:-mt-1 sm:text-display">
          {book.name}
          {book.subtitle && <span className="block text-body tracking-normal sm:text-title">{book.subtitle}</span>}
        </h1>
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
      <div className="col-span-2 sm:col-span-1 sm:col-start-2">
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
    </header>
  )
}
