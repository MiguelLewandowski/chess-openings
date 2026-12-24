import type { ReactNode } from 'react'
import type { PawnRank, TrailPawnRank } from '@chess-openings/domain'
import { cn } from '@/lib/cn'
import type { EngravedSide } from './EngravedPiece'
import { FRAME, PrintedBoard } from './PrintedBoard'

// One lesson's pawn on its file of the board, with words beside the squares.
//
//   <PawnFile side="white" rank={5} from={2} label={pawnLabel(t.pawn, 5)} notes={[
//     { rank: 5, text: 'Seu peão saiu de casa', strong: true },
//     { rank: 6, text: 'amanhã, se você lembrar' },
//   ]} />
//
// `from` makes the pawn walk to its square as the file appears (only at the moment it walked:
// leave it out anywhere else). The file takes the height its box gives, within `className`.
// `label` is the whole picture for a screen reader; the notes are read after it.

const SQUARE = 33
// The frame and the squares as grid rows, for whatever is written beside them.
export const FILE_ROWS = `${FRAME}fr repeat(7, ${SQUARE}fr) ${FRAME}fr`

export interface PawnNote {
  rank: PawnRank
  text: string
  strong?: boolean
}

export function PawnFile({
  rank,
  from,
  side,
  lit = null,
  goesOff,
  label,
  notes = [],
  children,
  className,
}: {
  // The student's own pawn, on the beginner's trail, also stops on the 3rd rank.
  rank: TrailPawnRank
  from?: PawnRank
  side: EngravedSide
  // The square whose day is today; with `goesOff`, the day this run has just answered.
  lit?: PawnRank | null
  goesOff?: boolean
  label: string
  notes?: PawnNote[]
  // Beside the file in place of the notes (the big queen of a promotion).
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex h-[241px] gap-4', className)}>
      <div role="img" aria-label={label} className="h-full shrink-0">
        <PrintedBoard files={[{ key: 'file', rank, lit, goesOff, from }]} side={side} square={SQUARE} path goal className="h-full w-auto" />
      </div>
      {children ?? (
        // The rows of the board, so each note sits beside its square at any height.
        <ul className="grid min-w-0 flex-1" style={{ gridTemplateRows: FILE_ROWS }}>
          {notes.map((note) => (
            <li key={note.rank} style={{ gridRow: 10 - note.rank }} className={cn('flex items-center leading-tight', note.strong ? 'font-display text-[20px] font-semibold text-ink-900' : 'text-caption text-ink-600')}>
              {note.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
