'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useGameStore } from '@/store/GameStore'
import { practiceFeedback } from '@/lib/practice-feedback'
import { cn } from '@/lib/cn'

// The walnut frame around the lesson board. In practice it answers each move on the board
// itself, where the student is looking: a red ring and a small nudge for a wrong move, a green
// ring for a right one. The ring is keyed by the move, so each one replays the animation; the
// nudge goes through the Web Animations API, since re-keying the frame would rebuild the board.
// `inked`: the lesson's notebook answers in its pen colors (green ink, the margin's red ink)
// rather than the alarm red.
export default function BoardFrame({ children, className, inked = false }: { children: ReactNode; className?: string; inked?: boolean }) {
  const feedback = useGameStore((s) =>
    practiceFeedback({
      status: s.status,
      mode: s.mode,
      guided: s.guided,
      pausedReplies: s.pausedReplies,
      hintLevel: s.hintLevel,
      currentNodeId: s.currentNodeId,
      moves: s.exerciseMoves,
    }),
  )
  const mistakes = useGameStore((s) => s.mistakes)
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  const status = useGameStore((s) => s.status)

  // Green only at the moment of the move (the opponent's think time), not for the whole turn.
  const flash = feedback === 'wrong' ? 'wrong' : feedback === 'correct' && status === 'thinking' ? 'correct' : null

  const frameRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (mistakes === 0 || !frameRef.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    frameRef.current.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }],
      { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )
  }, [mistakes])

  return (
    <div
      ref={frameRef}
      className={cn('relative rounded-[10px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)', className)}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[7px]">{children}</div>
      {flash && (
        <span
          key={flash === 'wrong' ? `wrong-${mistakes}` : `correct-${currentNodeId}`}
          aria-hidden
          className={cn(
            'board-flash pointer-events-none absolute -inset-1 rounded-[15px] ring-4',
            flash === 'wrong' ? (inked ? 'ring-margin-ink/70' : 'ring-danger') : inked ? 'ring-accent/70' : 'ring-success',
          )}
        />
      )}
    </div>
  )
}
