import type { ReactNode } from 'react'
import { BookCover } from '@/components/notebook'
import { format } from '@/i18n/format'
import type { BookOfferView } from '@/lib/book-offer'
import type { OwnedCourseView } from '@/lib/owned-course'

/** One book, alone on the page: the big cover, what is said about it, whose it is and what to do. */
export function BookStage({
  book,
  author,
  by,
  title,
  children,
}: {
  // Null when nobody could say which book it is: the words stand alone.
  book: BookOfferView | null
  author: OwnedCourseView['author']
  // "com {author}"
  by: string
  title: string
  children: ReactNode
}) {
  return (
    <div className="flex w-full max-w-[26rem] flex-col items-center gap-6 text-center sm:max-w-3xl sm:flex-row sm:gap-14 sm:text-left">
      {book && (
        <BookCover
          name={book.name}
          language={book.language}
          cloth={book.cloth}
          side={null}
          badge={null}
          board={book.board}
          lessons={book.lessons}
          className="shrink-0 [zoom:1.5] sm:[zoom:1.45]"
        />
      )}
      <div className="w-full min-w-0">
        <h1 className="font-display text-display font-medium leading-[1.05] tracking-[-0.02em] text-ink-900 text-balance">{title}</h1>
        {book && (
          <p lang={book.language} className="mt-3 font-display text-sub font-semibold leading-tight text-ink-900 [overflow-wrap:anywhere]">
            {book.name}
          </p>
        )}
        {author && (
          <p className="mt-2 flex items-center justify-center gap-2.5 text-body leading-tight text-ink-900 sm:justify-start">
            {author.photo && (
              // eslint-disable-next-line @next/next/no-img-element -- a data: address: there is nothing to optimize
              <img src={author.photo} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-[2px] border border-border-default object-cover" />
            )}
            <span className="min-w-0 [overflow-wrap:anywhere]">{format(by, { author: author.name })}</span>
          </p>
        )}
        {children}
      </div>
    </div>
  )
}
