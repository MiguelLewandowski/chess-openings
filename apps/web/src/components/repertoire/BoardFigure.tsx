import { ChessBoard } from '@/components/chess/board/ChessBoard'
import { cn } from '@/lib/cn'
import type { BoardAfter } from '@/lib/repertoire'
import type { PieceColor } from '@chess-openings/domain'

// The board beside its column, or above it on a phone. `--around` and `--above` come from the page;
// `--list` is the room a phone may give back to the board.
export function BoardFigure({ board, side, label, onPlay, className }: { board: BoardAfter; side: PieceColor; label: string; onPlay?: (san: string | null) => void; className?: string }) {
  return (
    <figure className={cn('m-0 aspect-square w-[min(100%,calc(100dvh-var(--around)+var(--list,0px)),340px)] min-w-[168px] self-center rounded-[10px] bg-(--board-frame) p-1 shadow-(--shadow-board) lg:w-full lg:self-start lg:p-1.5', className)}>
      <div className="h-full w-full overflow-hidden rounded-[7px]">
        <ChessBoard fen={board.fen} side={side} lastMove={board.lastMove} moves={onPlay && board.moves} onMove={(from, to) => onPlay?.(board.sanOf(from, to))} label={label} />
      </div>
    </figure>
  )
}
