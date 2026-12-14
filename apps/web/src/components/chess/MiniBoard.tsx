import { miniBoardSquaresHtml } from '@/lib/mini-board'
import { cn } from '@/lib/cn'

// Static, non-interactive board for previews. It renders on the server; the lesson screen
// keeps the interactive chessground board. The pieces are the same cburnett set as the lesson
// board (chessground's own <piece> element and CSS), so a cover and the lesson it opens show the
// same set; `.mini-piece` sizes them to their square. The squares go in as one string
// (lib/mini-board): the same markup, without a React node per square.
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
        'grid grid-cols-8 grid-rows-8 aspect-square overflow-hidden rounded-[6px] border-[3px] border-(--board-frame) bg-(--board-frame) shadow-(--shadow-board) [container-type:inline-size]',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: miniBoardSquaresHtml(fen, orientation) }}
    />
  )
}
