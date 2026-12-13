import { boardFromFen, type PieceType } from '@/lib/fen'
import { cn } from '@/lib/cn'

const ROLE: Record<PieceType, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

// The same cburnett pieces as the lesson board (chessground's own <piece> element and CSS), so
// a cover and the lesson it opens show the same set. `.mini-piece` sizes them to their square.
function Piece({ type, color }: { type: PieceType; color: 'w' | 'b' }) {
  return (
    <span
      className="cg-wrap mini-piece"
      aria-hidden
      // <piece> is chessground's element, not an HTML one; as markup React leaves it alone.
      dangerouslySetInnerHTML={{ __html: `<piece class="${ROLE[type]} ${color === 'w' ? 'white' : 'black'}"></piece>` }}
    />
  )
}

// Static, non-interactive board for previews. It renders on the server; the lesson screen
// keeps the interactive chessground board.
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
  const ranks = boardFromFen(fen)
  const board = orientation === 'black' ? ranks.map((rank) => [...rank].reverse()).reverse() : ranks

  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        'grid grid-cols-8 grid-rows-8 aspect-square overflow-hidden rounded-[6px] border-[3px] border-(--board-frame) bg-(--board-frame) shadow-(--shadow-board) [container-type:inline-size]',
        className,
      )}
    >
      {board.map((rank, r) =>
        rank.map((piece, f) => (
          <div
            key={`${r}-${f}`}
            className={cn('relative', (r + f) % 2 === 0 ? 'bg-(--board-light)' : 'bg-(--board-dark)')}
          >
            {piece && <Piece type={piece.type} color={piece.color} />}
          </div>
        )),
      )}
    </div>
  )
}
