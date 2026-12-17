'use client'

import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { boardSizeStyle, readBoardSize, subscribeBoardSize } from '@/lib/board-size'

// Hands the board size the student chose (`--board-pref`) to every screen of the app. `contents`:
// it only carries the variable; the shell keeps the body's layout. `initial` is what the layout
// read from the cookie, so the first paint already has the board at the chosen size.
export function BoardSizeScope({ initial, className, children }: { initial: number | null; className?: string; children: ReactNode }) {
  const size = useSyncExternalStore(subscribeBoardSize, readBoardSize, () => initial)
  return (
    <div data-board-scope className={`contents ${className ?? ''}`} style={boardSizeStyle(size) as CSSProperties}>
      {children}
    </div>
  )
}
