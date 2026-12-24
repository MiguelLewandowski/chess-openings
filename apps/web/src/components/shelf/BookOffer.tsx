import Link from 'next/link'
import type { ReactNode } from 'react'
import { BookCover } from '@/components/notebook'
import { GuestEntryButton } from '@/components/GuestButton'
import { buttonClasses } from '@/components/ui'
import type { BookOfferView } from '@/lib/book-offer'
import { cn } from '@/lib/cn'

/**
 * One book handed over the counter: its cover, why this one, and the button that opens it on the
 * board. A visitor enters as a guest with that same click.
 */
export function BookOffer({
  book,
  label,
  why,
  lesson,
  href,
  action,
  free,
  guided,
  signedIn,
  archetype,
  children,
  className,
}: {
  book: BookOfferView
  // "Um livro para começar"
  label?: string
  why: ReactNode
  // The lesson the button opens, when it is not simply the first.
  lesson?: string
  href: string
  action: string
  free: string
  guided: boolean
  signedIn: boolean
  // The style quiz's result, which a visitor entering here keeps.
  archetype?: string
  children?: ReactNode
  className?: string
}) {
  return (
    <section className={cn('sheet-live flex items-start gap-4 p-4 sm:gap-6 sm:p-5', className)}>
      <BookCover
        small
        name={book.name}
        language={book.language}
        cloth={book.cloth}
        side={null}
        badge={null}
        board={book.board}
        lessons={book.lessons}
        className="shrink-0 max-[420px]:w-[96px]"
      />
      <div className="min-w-0 flex-1">
        {label && <p className="text-caption text-ink-600">{label}</p>}
        <p lang={book.language} className="font-display text-title font-semibold leading-[1.08] text-ink-900 [overflow-wrap:anywhere]">
          {book.name}
          {book.subtitle && <span className="block text-body font-normal">{book.subtitle}</span>}
        </p>
        {lesson && (
          <p lang={book.language} className="mt-0.5 font-display text-body italic leading-snug text-ink-800">
            {lesson}
          </p>
        )}
        <p className="mt-1.5 text-caption leading-snug text-ink-700">{why}</p>
        {book.languageNotice && <p className="mt-1 text-caption text-ink-600">{book.languageNotice}.</p>}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {signedIn ? (
            <Link href={href} className={buttonClasses({ size: 'lg' })}>
              {action}
            </Link>
          ) : (
            <>
              <GuestEntryButton label={action} variant="primary" size="lg" next={href} guided={guided} archetype={archetype} />
              <p className="text-caption text-ink-600">{free}</p>
            </>
          )}
        </div>
        {children}
      </div>
    </section>
  )
}
