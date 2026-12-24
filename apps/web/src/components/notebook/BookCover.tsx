import { MiniBoard } from '@/components/chess/MiniBoard'
import { BrandSymbol } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { Cloth } from '@/lib/bookshelf'

const SIZE = {
  small: 'w-[116px] pt-3 pr-3 pb-3 pl-[16px]',
  shelf: 'w-[116px] pt-3 pr-3 pb-3 pl-[16px] sm:w-[188px] sm:pt-5 sm:pr-4 sm:pb-4 sm:pl-6',
  large: 'w-[clamp(220px,calc(100dvh-420px),400px)] pt-7 pr-6 pb-5 pl-9',
}

// The literal class per cloth, so Tailwind finds every one of them in the source.
const CLOTH_BG: Record<Cloth, string> = {
  green: 'bg-cloth-green',
  wine: 'bg-cloth-wine',
  navy: 'bg-cloth-navy',
  plum: 'bg-cloth-plum',
  slate: 'bg-cloth-slate',
  walnut: 'bg-cloth-walnut',
  ochre: 'bg-cloth-ochre',
}

// A course's cover as the shelf shows it (cloth, side, name, the cover position and the lesson
// count), lying flat and not a link: the course page's book. The shelf's own cover stays in
// Bookshelf, where it is a 3D book to pick up.
export function BookCover({
  name,
  language,
  cloth,
  side,
  badge,
  board,
  lessons,
  small = false,
  large = false,
  className,
}: {
  name: string
  language: string
  cloth: Cloth
  // "De brancas"; null for the tutorial or a course without a cover line.
  side: string | null
  // The course language, when it is not the interface's.
  badge: string | null
  board: { fen: string; orientation: 'white' | 'black'; label: string } | null
  lessons: string
  // The phone's size on every screen.
  small?: boolean
  // The book standing alone on the sign-in page, as tall as the window lets it.
  large?: boolean
  className?: string
}) {
  const size = large ? 'large' : small ? 'small' : 'shelf'
  const foot = badge ?? lessons
  // "15 lecciones" and the mark do not share a narrow foot: the words win, until not even they fit.
  const long = foot.length > 10
  return (
    <div
      aria-hidden
      className={cn('nb-cover flex flex-col', CLOTH_BG[cloth], SIZE[size], className)}
    >
      {side && <span className="font-body text-caption sm:text-caption font-semibold uppercase tracking-[0.04em] text-(--cover-gold)">{side}</span>}
      <span lang={language} className={cn('mt-1 font-display font-medium leading-[1.05] text-(--cover-ink) [overflow-wrap:anywhere]', size === 'large' ? 'text-title' : 'text-caption', size === 'shelf' && 'sm:mt-2 sm:text-sub')}>
        {name}
      </span>
      <div className={cn('mt-2.5', size !== 'small' && 'sm:mt-4')}>
        {board ? (
          <MiniBoard fen={board.fen} orientation={board.orientation} label={board.label} className="w-full rounded-none border-black/35 border-2 shadow-none" />
        ) : (
          <div className="aspect-square w-full border-2 border-(--cover-gold)/40" />
        )}
        <div className="@container mt-1.5 sm:mt-2.5">
          <div className="flex items-center justify-between gap-1 font-body text-caption font-medium text-(--cover-gold)">
            <span className={cn('[&_path]:fill-(--cover-gold) [&_svg]:h-3 [&_svg]:w-3 sm:[&_svg]:h-3.5 sm:[&_svg]:w-3.5', long && '@min-[84px]:@max-[108px]:hidden')}>
              <BrandSymbol label="" small />
            </span>
            <span className={cn('truncate', long && '@max-[84px]:hidden')}>{foot}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
