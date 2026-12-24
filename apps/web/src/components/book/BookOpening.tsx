import Link from 'next/link'
import { BookCover } from '@/components/notebook'
import { GuestEntryButton } from '@/components/GuestButton'
import { MoveText } from '@/components/chess/MoveText'
import { buttonClasses } from '@/components/ui'
import type { BookOfferView } from '@/lib/book-offer'

/** The top of a course's public page: the cover, what the book does, and the button that opens its first lesson. */
export function BookOpening({
  book,
  promise,
  moves,
  firstLesson,
  play,
  note,
  sale,
  signIn,
}: {
  book: BookOfferView
  promise: string
  // The cover's line; null when there is none to show (an endgame, the tutorial).
  moves: string | null
  // Undefined when a visitor cannot open it: the way in is the account.
  firstLesson: string | undefined
  play: string
  // Beside the button: what playing it costs.
  note: string
  // Where on the page the whole course is sold; null when it is not.
  sale: string | null
  signIn: { label: string; href: string }
}) {
  return (
    <header className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-5 sm:gap-x-10">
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
      <div className="min-w-0 self-center sm:self-end">
        <h1 lang={book.language} className="font-display text-title font-medium leading-[1.06] tracking-[-0.02em] text-ink-900 [overflow-wrap:anywhere] sm:text-display">
          {book.name}
          {book.subtitle && <span className="block text-body tracking-normal sm:text-title">{book.subtitle}</span>}
        </h1>
        <p className="mt-2 text-body text-ink-700">{book.details}</p>
        {moves && (
          <p className="moves mt-1 text-body italic text-ink-600">
            <MoveText text={moves} language={book.language} />
          </p>
        )}
        {book.languageNotice && <p className="mt-1 text-body text-ink-600">{book.languageNotice}.</p>}
      </div>
      <div className="col-span-2 sm:col-span-1 sm:col-start-2">
        <p className="max-w-[34rem] font-display text-body leading-relaxed text-ink-800 sm:text-sub">{promise}</p>
        <div className="mt-5 flex flex-col gap-x-5 gap-y-2 sm:flex-row sm:items-center">
          {firstLesson ? (
            <>
              <GuestEntryButton label={play} variant="primary" size="lg" next={firstLesson} guided buttonClassName="w-full sm:w-auto" />
              <p className="text-center text-body text-ink-600 sm:text-left">
                {sale ? (
                  <a href={`#${sale}`} className="underline decoration-border-default underline-offset-4 hover:text-ink-900">
                    {note}
                  </a>
                ) : (
                  note
                )}
              </p>
            </>
          ) : (
            <Link href={signIn.href} className={buttonClasses({ size: 'lg' })}>
              {signIn.label}
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
