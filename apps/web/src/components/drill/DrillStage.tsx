'use client'

import type { ReactNode } from 'react'
import { BoardResizeHandle } from '@/components/chess/BoardResizeHandle'
import { NotebookSheet } from '@/components/notebook'
import { cn } from '@/lib/cn'

// The board beside a sheet of paper, as in a lesson: the board grows with the space but never
// past the visible height, and the sheet is as tall as the board. On a phone the board sticks under
// the top bar while the sheet scrolls, with a margin narrow enough to keep each square a full
// finger wide (44 px at 390). On a short screen (a laptop at 200%) it scrolls away with the page:
// stuck, it would cover the sheet. Short but wide (a phone on its side), the two go side by side.
// From the two-column layout the student can make it smaller with the handle at its corner.
// `--drill-board` is the board's side beside the sheet, as in the lesson: the height left under the
// way back (36px + 8px) and the page's padding (2rem; below lg the phone bar and the wider padding),
// or the width left beside the sheet's minimum (22rem) and the 20px gap, whichever is smaller.
export function DrillStage({ board, children, foot, boardOnPhone = true }: {
  board: ReactNode
  children: ReactNode
  // The small print, at the bottom of the sheet.
  foot?: ReactNode
  // False once the board has nothing more to say: on a phone the way on comes first.
  boardOnPhone?: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-6 short-wide:grid-cols-[var(--drill-side)_minmax(0,1fr)] short-wide:items-start short-wide:gap-4 [--drill-side:max(13rem,calc(100dvh-8.5rem))] [--drill-board:min(max(280px,var(--board-pref,100000px)),calc(100dvh-4.75rem),calc(100cqw-22rem-1.25rem))] max-lg:[--drill-board:min(max(280px,var(--board-pref,100000px)),calc(100dvh-9.75rem),calc(100cqw-22rem-1.25rem))] @4xl:grid-cols-[var(--drill-board)_minmax(22rem,28.75rem)] @4xl:justify-center @4xl:gap-5 @4xl:items-start">
      <figure
        className={cn(
          'm-0 flex justify-center min-w-0 sticky [@media(max-height:560px)_and_(max-width:599.98px)]:static top-14 short-wide:top-16 z-[5] -mx-4 px-2 pb-2 bg-surface-app sm:-mx-6 sm:px-6 short-wide:mx-0 short-wide:p-0 lg:static lg:mx-0 lg:px-0 lg:pb-0 @4xl:static @4xl:mx-0 @4xl:px-0 @4xl:pb-0 @4xl:bg-transparent',
          !boardOnPhone && '@max-4xl:hidden',
        )}
      >
        <div className="relative w-full max-w-[max(13rem,calc(100dvh-26.5rem))] lg:@max-4xl:max-w-[calc(100dvh-10rem)] short-wide:max-w-none @4xl:max-w-none">
          {board}
          <BoardResizeHandle className="hidden @4xl:flex" />
        </div>
      </figure>
      <NotebookSheet ruled={false} as="section" className="min-w-0 px-5 pt-4 pb-4 sm:px-8 short-wide:px-5 short-wide:pt-3 @4xl:flex @4xl:min-h-full @4xl:flex-col @4xl:self-stretch @4xl:pt-8 @4xl:pb-6">
        {children}
        {foot && (
          <div className="pt-4 @4xl:mt-auto @4xl:pt-8">
            <div className="border-t border-paper-edge pt-3 text-[16px] text-ink-600">{foot}</div>
          </div>
        )}
      </NotebookSheet>
    </div>
  )
}

// The drill's button, always on screen: when the sheet is longer than the window it stays at the
// bottom, above the tabs, and the text scrolls behind it. So whatever comes before it may be as long
// as it needs, as long as its first sentence comes first.
export function DrillAction({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'sticky z-[4] -mx-2 px-2 pt-2 pb-3.5 bg-paper bottom-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] [@media(max-height:480px)]:bottom-0 lg:bottom-0',
        'before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-4 before:bg-linear-to-t before:from-paper before:to-transparent',
        className,
      )}
    >
      {children}
    </div>
  )
}
