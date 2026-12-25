'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Cpu } from 'lucide-react'
import type { LessonNextStep } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { planParam } from '@/lib/game-plan'
import { browserSessionStorage } from '@/lib/pending-completion'
import { clearSavedGame } from '@/lib/saved-game'
import type { BotLevelKey } from '@/lib/sparring-bot'
import { useGameStore } from '@/store/GameStore'

// Opens the current board in a free game against the computer, to try the position out. `after`: the
// reply already played there, so the game opens on the student's turn. `level`: the opponent the
// words name; without it the page picks its usual one. `plan`: the next moves of the line, which the
// game keeps in sight. `children`: words of its own, for a link
// without the icon.
export function PlayFromHere({ className, after, level, plan, children }: { className?: string; after?: string | null; level?: BotLevelKey; plan?: LessonNextStep[]; children?: ReactNode }) {
  const here = useGameStore((s) => s.fen)
  const fen = (after && ChessWrapper.playMove(here, after)?.newFen) || here
  const playerColor = useGameStore((s) => s.playerColor)
  const pathname = usePathname()
  const { t } = useI18n()
  const query = new URLSearchParams({ fen, color: playerColor, from: pathname, ...(level && { level }), ...(plan?.length && { plan: planParam(plan) }) })

  return (
    <Link
      href={`/play?${query.toString()}`}
      // The same position asked again from the lesson is a new game, not the one left before.
      onClick={() => clearSavedGame(browserSessionStorage())}
      className={children ? className : cn('inline-flex items-center gap-1.5 text-caption font-semibold text-accent hover:text-accent-hover transition-colors', className)}
    >
      {children ?? (
        <>
          <Cpu className="w-4 h-4" aria-hidden />
          {t.chess.coach.playFromHere}
        </>
      )}
    </Link>
  )
}
