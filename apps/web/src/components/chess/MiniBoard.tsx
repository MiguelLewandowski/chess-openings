'use client'

import { miniBoardPiecesHtml } from '@/lib/mini-board'
import { cn } from '@/lib/cn'

// Static, non-interactive board for previews; the lesson screen keeps the interactive chessground
// board. The pieces are the same cburnett set as the lesson board (chessground's own <piece>
// element and CSS), so a cover and the lesson it opens show the same set. They go in as one string
// (lib/mini-board), without a React node per piece.
// A Client Component for its weight, not for behavior: the server still draws it in the HTML, but
// the page's data then carries its FEN (70 bytes) instead of the whole drawing a second time.
export function MiniBoard({
  fen,
  className,
  label,
  orientation = 'white',
}: {
  fen: string
  className?: string
  label: string
  // From Black's side the board turns around: a8 at the bottom right.
  orientation?: 'white' | 'black'
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        'aspect-square overflow-hidden rounded-[6px] border-[3px] border-(--board-frame) bg-(--board-frame) shadow-(--shadow-board) [container-type:inline-size]',
        className,
      )}
    >
      <div aria-hidden className="cg-wrap mini-pieces" dangerouslySetInnerHTML={{ __html: miniBoardPiecesHtml(fen, orientation) }} />
    </div>
  )
}
