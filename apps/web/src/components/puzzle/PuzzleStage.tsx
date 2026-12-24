'use client'

import type { ReactNode } from 'react'
import type { PuzzleSource } from '@chess-openings/domain'
import Board from '@/components/chess/Board'
import BoardFrame from '@/components/chess/BoardFrame'
import { DrillStage } from '@/components/drill/DrillStage'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'

// The puzzle's stage: the lesson's board, fed by the store, and the credit at the foot of the sheet
// (the database's license asks for nothing, but credit is due).
export function PuzzleStage({ children, credit = true }: { children: ReactNode; credit?: boolean }) {
  const { t } = useI18n()
  return (
    <DrillStage
      board={
        <BoardFrame inked className="w-full aspect-square">
          <Board />
        </BoardFrame>
      }
      foot={credit && <LichessCredit>{t.puzzle.credit}</LichessCredit>}
    >
      {children}
    </DrillStage>
  )
}

export function LichessCredit({ children }: { children: ReactNode }) {
  return (
    <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-ink-900 hover:underline">
      {children}
    </a>
  )
}

export function themeName(t: Messages, theme: string): string {
  const names: Record<string, string> = t.puzzle.themes.names
  return names[theme] ?? theme
}

export function puzzleSourceLabel(t: Messages, source: PuzzleSource, theme?: string): string {
  const s = t.puzzle.trainer.sources
  if (source === 'theme') return format(s.theme, { theme: theme ? themeName(t, theme) : '' })
  return s[source]
}
