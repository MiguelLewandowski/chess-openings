import { annotatedBoardSvg } from '@/lib/annotated-board'
import type { StyleCardModel } from '@/lib/style-card'
import { BrandLogo } from '@/components/ui'
import { cn } from '@/lib/cn'

// The style card (direction D): a player's card in paper, like a 19th-century publisher's, with
// the archetype, its champion, a quiz position of that style and four marks. The same card goes
// on the result, on the profile (as a seal, smaller) and, drawn on the server, in the share image.
export function StyleCard({
  card,
  name,
  labels,
  compact = false,
  className,
}: {
  card: StyleCardModel
  name?: string
  labels: { label: string; playsLike: string }
  compact?: boolean
  className?: string
}) {
  const board = annotatedBoardSvg({
    fen: card.fen,
    size: 400,
    label: card.caption,
    course: card.arrow,
    pieceHref: (color, role) => `/pieces/cburnett/${color}${role}.svg`,
    coords: false,
    // From the side that plays the card's move, as the quiz showed it.
    orientation: card.orientation,
  })

  return (
    // The compact card is a thumbnail of the whole card (its title and player are written beside
    // it at reading size): a picture, not text to read, so it is out of the 16 px rule.
    <figure
      data-thumbnail={compact || undefined}
      aria-hidden={compact || undefined}
      className={cn(
        'bg-surface-card text-ink-900 shadow-(--shadow-board) rounded-[3px]',
        compact ? 'p-1.5 w-[148px]' : 'p-2.5 w-full max-w-[400px]',
        className,
      )}
    >
      <div className={cn('border border-ink-900 outline outline-ink-900 -outline-offset-4 rounded-[2px]', compact ? 'px-2.5 pt-2.5 pb-2' : 'px-5 pt-5 pb-4')}>
        <div className="flex items-center justify-between gap-2">
          {/* `!`: the logo's own h-9 would otherwise win (cn does not merge classes). */}
          <BrandLogo className={compact ? 'h-2.5! min-w-0' : 'h-4! min-w-0'} />
          <span className={cn('font-display italic text-ink-500', compact ? 'text-[8px]' : 'text-caption')}>{labels.label}</span>
        </div>
        <p className={cn('font-display font-medium leading-none tracking-[-0.01em]', compact ? 'mt-2 text-[17px]' : 'mt-5 text-[40px]')}>{card.title}</p>
        <p className={cn('font-display italic text-ink-700', compact ? 'mt-0.5 text-[9px]' : 'mt-1.5 text-[18px]')}>
          {labels.playsLike} <b className="not-italic font-semibold text-ink-900">{card.champion}</b>
        </p>
        <div
          className={cn('border border-border-strong bg-surface-raised [&>svg]:block [&>svg]:h-auto [&>svg]:w-full', compact ? 'mt-1.5 p-0.5' : 'mt-4 p-1')}
          dangerouslySetInnerHTML={{ __html: board }}
        />
        {!compact && <figcaption className="font-display italic text-caption leading-snug text-ink-500 mt-1.5">{card.caption}</figcaption>}
        <dl className={cn('border-t border-border-default', compact ? 'mt-1.5 pt-1' : 'mt-4 pt-2.5')}>
          {card.traits.map((trait) => (
            <div key={trait.key} className={cn('flex items-center justify-between font-display', compact ? 'text-[8px] py-px' : 'text-[17px] py-1')}>
              <dt>{trait.label}</dt>
              <dd className={cn('flex', compact ? 'gap-[3px]' : 'gap-1.5')} aria-label={`${trait.value}/5`}>
                {Array.from({ length: 5 }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden
                    className={cn(
                      'rotate-45 border',
                      compact ? 'size-[5px]' : 'size-[11px]',
                      i < trait.value ? 'bg-ink-900 border-ink-900' : 'border-ink-600',
                    )}
                  />
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <div className={cn('flex items-baseline justify-between gap-2 border-t border-border-default font-display', compact ? 'mt-1.5 pt-1 text-[8px]' : 'mt-3 pt-2.5 text-caption')}>
          <span className="font-semibold text-accent">{card.path}</span>
          {name && <i className="text-ink-500 truncate">{name}</i>}
        </div>
      </div>
    </figure>
  )
}
