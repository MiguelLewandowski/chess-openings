import type { ReactNode } from 'react'
import type { Challenge } from '@chess-openings/domain'
import { BoardResizeHandle } from '@/components/chess/BoardResizeHandle'
import '@/components/chess/lesson.css'
import './challenge.css'

// The lesson's own page (lesson.css): the board, the fold and the sheet, always in the same place.
export function ChallengeFrame({ board, children, notice = false, closing = false, looking = false }: { board: ReactNode; children: ReactNode; notice?: boolean; closing?: boolean; looking?: boolean }) {
  return (
    <section className="ls ch" data-notice={notice || undefined}>
      <div className="ls-book" data-step={closing ? 'close' : 'play'} data-looking={looking || undefined}>
        <figure className="ls-board m-0" data-lesson-board>
          <div className="ls-frame relative rounded-[10px] bg-(--board-frame) p-1 shadow-(--shadow-board) sm:p-1.5">
            <div className="relative h-full w-full overflow-hidden rounded-[7px]">{board}</div>
          </div>
          <BoardResizeHandle className="ls-grip" />
        </figure>
        <div className="ls-ribbon" aria-hidden />
        <section className="ls-sheet" data-lesson-sheet tabIndex={-1}>
          {children}
        </section>
      </div>
    </section>
  )
}

export const boardSide = ({ side }: Pick<Challenge, 'side'>) => (side === 'BLACK' ? 'black' : 'white')
