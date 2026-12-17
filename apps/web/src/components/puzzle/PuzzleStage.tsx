'use client'

import type { ReactNode } from 'react'
import type { PuzzleSource } from '@chess-openings/domain'
import Board from '@/components/chess/Board'
import BoardFrame from '@/components/chess/BoardFrame'
import { BoardResizeHandle } from '@/components/chess/BoardResizeHandle'
import { NotebookSheet } from '@/components/notebook'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'

// The board beside a sheet of paper, as in a lesson: the board grows with the space but never
// past the visible height, and on a phone it sticks under the top bar while the sheet scrolls.
// From the two-column layout the student can make it smaller with the handle at its corner.
// `--puzzle-board` is the board's side beside the sheet, as in the lesson: the height left under the
// way back (36px + 8px) and the page's padding (2rem; below lg the phone bar and the wider padding),
// or the width left beside the sheet's minimum (22rem) and the 20px gap, whichever is smaller.
export function PuzzleStage({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-6 [--puzzle-board:min(max(280px,var(--board-pref,100000px)),calc(100dvh-4.75rem),calc(100cqw-22rem-1.25rem))] max-lg:[--puzzle-board:min(max(280px,var(--board-pref,100000px)),calc(100dvh-9.75rem),calc(100cqw-22rem-1.25rem))] @4xl:grid-cols-[var(--puzzle-board)_minmax(22rem,28.75rem)] @4xl:justify-center @4xl:gap-5 @4xl:items-start">
      <figure className="m-0 flex justify-center min-w-0 sticky top-14 z-[5] -mx-4 px-4 pb-2 bg-surface-app sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:px-0 lg:pb-0 @4xl:static @4xl:mx-0 @4xl:px-0 @4xl:pb-0 @4xl:bg-transparent">
        <div className="w-full max-w-[max(13rem,calc(100dvh-24rem))] lg:@max-4xl:max-w-[calc(100dvh-10rem)] @4xl:max-w-none">
          {aside}
          <div className="relative">
            <BoardFrame inked className="w-full aspect-square">
              <Board />
            </BoardFrame>
            <BoardResizeHandle className="hidden @4xl:flex" />
          </div>
        </div>
      </figure>
      <NotebookSheet ruled={false} as="section" className="min-w-0 px-5 pt-4 pb-4 sm:px-8 @4xl:pt-8 @4xl:pb-8">
        {children}
      </NotebookSheet>
    </div>
  )
}

// The database's license asks for nothing, but credit is due.
export function PuzzleCredit() {
  const { t } = useI18n()
  return (
    <p className="mt-8 border-t border-paper-edge pt-3 text-caption text-ink-500">
      <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer" className="hover:text-ink-700 underline-offset-4 hover:underline">
        {t.puzzle.credit}
      </a>
    </p>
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
