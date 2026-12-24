import type { ReactNode } from 'react'
import type { Notebook } from '@chess-openings/domain'
import { PawnBoard } from '@/components/ui'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { courseName } from '@/lib/course-name'

/**
 * The course as the board of its pawns, with the words beside it. Only for who has started: with
 * every pawn at home it says nothing and takes the room of what sells the course.
 */
export function BookPawns({
  notebook,
  current,
  href,
  t,
  locale,
  children,
}: {
  notebook: Notebook
  current?: number
  href: (pawn: Notebook['pawns'][number]) => string
  t: Messages
  locale: Locale
  children: ReactNode
}) {
  const square = 37
  const width = `calc(${notebook.pawns.length * square + 10}px * var(--board-scale, 1))`
  return (
    <div className="board-room flex flex-col gap-x-10 gap-y-5 md:flex-row md:items-start">
      <div className="max-w-full md:min-w-[218px]" style={{ width }}>
        <PawnBoard notebook={{ ...notebook, name: courseName(notebook.name) }} t={t.pawn} locale={locale} square={square} current={current} href={href} />
      </div>
      <div className="min-w-0 flex-1 md:min-w-[200px]">{children}</div>
    </div>
  )
}
