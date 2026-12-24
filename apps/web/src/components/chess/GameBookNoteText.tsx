'use client'

import type { GameBookNote } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { sanToLanguage } from '@/lib/notation-words'
import { whenBack } from '@/lib/pawn'

// The end of a game against the openings the student studies: the move at which they left the book,
// whether the line comes back because of it, and the way to play again from there.
export function GameBookNoteText({ note, onRedo, className }: { note: GameBookNote; onRedo: (ply: number) => void; className?: string }) {
  const { t, locale } = useI18n()
  const m = t.chess.sparring.book
  const said = format(m[note.kind], {
    number: formatNumber(locale, note.number),
    played: sanToLanguage(note.played, locale),
    book: sanToLanguage(note.book, locale),
    lesson: formatNumber(locale, note.lessonOrder),
  })
  return (
    <div className={cn('text-[17px] leading-snug text-ink-700', className)}>
      <p>
        {said}
        {note.returns && ` ${format(m.returns, { when: whenBack(t.pawn, locale, note.returns) })}`}
      </p>
      <button type="button" onClick={() => onRedo(note.ply)} className="link-pen py-1">
        {m.again}
      </button>
    </div>
  )
}
