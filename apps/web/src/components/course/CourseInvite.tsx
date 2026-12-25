import Link from 'next/link'
import { BuyLink } from '@/components/metrics/BuyLink'
import { BookCover } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import type { CourseInviteView } from '@/lib/course-invite'
import { cn } from '@/lib/cn'

/**
 * The offer of a course in place of a lesson that is closed: the book, how many lessons it still
 * opens, how it is bought and one button. It only draws the words it is given (`courseInvite`), so
 * it fits the end of the free lesson as well as the closed door.
 */
export function CourseInvite({ invite, className }: { invite: CourseInviteView; className?: string }) {
  const { book, rest, how, action, code } = invite
  const button = buttonClasses({ size: 'lg', className: 'mt-4 w-full' })
  return (
    <section data-course-invite className={cn('w-full', className)}>
      <div className="flex items-center gap-4">
        <BookCover name={book.name} language={book.language} cloth={book.cloth} side={null} badge={null} board={book.board} lessons={book.lessons} small className="shrink-0 [zoom:0.7]" />
        <div className="min-w-0 leading-snug">
          <p className="font-display text-sub font-semibold leading-tight text-ink-900 text-pretty">{rest}</p>
          {how && <p className="mt-1.5 text-body leading-snug text-ink-700">{how}</p>}
        </div>
      </div>
      {action.buy ? (
        <BuyLink href={action.href} {...action.buy} className={button}>
          {action.label}
        </BuyLink>
      ) : (
        <a href={action.href} className={button}>
          {action.label}
        </a>
      )}
      {code && (
        <Link href={code.href} className="mt-2 inline-block py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
          {code.label}
        </Link>
      )}
    </section>
  )
}
