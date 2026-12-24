import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import type { Language } from '@chess-openings/domain'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { BrandSymbol } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { Cloth } from '@/lib/bookshelf'
import type { CourseCover } from '@/lib/course-cover'
import { LEAF_SLOTS } from '@/lib/riffle-leaves'

const LEAF_KS = Array.from({ length: LEAF_SLOTS }, (_, i) => LEAF_SLOTS - i)

// A cloth-bound book facing out with its cover, as on the landing's shelf and in the library.
// It is a link to its course. Under the pointer or the keyboard focus (or a first tap, the
// [data-open] its row sets) the book squares up, its cover swings open and its leaves riffle to
// the title page. Server markup only; the motion is CSS (globals.css, "Shelf books"), scoped by
// a .bookshop ancestor.
export interface ShelfBookProps {
  href: string
  // The course's name, split at the colon: "Primeiros passos" / "como as peças se movem".
  name: string
  subtitle?: string
  // The language the course is written in (the name and subtitle are in it).
  language: Language
  cloth: Cloth
  cover: CourseCover | null
  // "De brancas", "Tutorial"; null when unknown.
  side: string | null
  // "In English" on a course in another language than the interface.
  badge: string | null
  // The board's accessible name.
  boardLabel: string
  // Bottom right of the cover: "15 lições", or "5 de 15" once started.
  footer: string
  // On the title page, over the action: "15 lições".
  pageNote: string
  // The title page's invitation: "Começar", "Continuar".
  pageAction: string
  // Read by screen readers instead of the cover: "Abertura do Bispo, de brancas, 15 lições".
  ariaLabel: string
  // A silk bookmark sticking out of the top: the course is being read.
  ribbon?: boolean
  // Shown open at its title page, without a pointer (the library prototype's desk).
  open?: boolean
  // A visitor's link goes through a redirect to the login page; prefetching those redirects
  // made Next reuse one course's redirect for another.
  prefetch?: boolean
  // Replaces the cover's lettering and board (the library's blank book); `cloth` then only
  // binds the spine and the back.
  coverContent?: ReactNode
  className?: string
  // Beside the link, never inside it (the library's admin delete button).
  children?: ReactNode
}

export function ShelfBook({
  href,
  name,
  subtitle,
  language,
  cloth,
  cover,
  side,
  badge,
  boardLabel,
  footer,
  pageNote,
  pageAction,
  ariaLabel,
  ribbon = false,
  open = false,
  prefetch,
  coverContent,
  className,
  children,
}: ShelfBookProps) {
  return (
    <li className="shelf-book" data-open={open ? '' : undefined}>
      <span aria-hidden className="shelf-shadow" />
      <Link href={href} draggable={false} prefetch={prefetch} aria-label={ariaLabel} className={cn('book', `cloth-${cloth}`, className)}>
        <div className="book-3d">
          {/* The book's body behind the front board: drawn in 3D, decorative. */}
          <span aria-hidden className="book-face face-back" />
          <span aria-hidden className="book-face face-spine" />
          <span aria-hidden className="book-face face-top" />
          <span aria-hidden className="book-face face-pages" />
          {ribbon && <span aria-hidden className="book-face book-ribbon" />}
          {/* The title page, shown once the cover is open: the course in its own language, the
              invitation in the reader's. */}
          <span aria-hidden className="title-page">
            <span className="tp-imprint">Casa Philidor</span>
            <span className="tp-rule" />
            <span className="tp-name" lang={language}>
              {name}
            </span>
            {(subtitle || side) && (
              <span className="tp-side" lang={subtitle ? language : undefined}>
                {subtitle ?? side?.toLowerCase()}
              </span>
            )}
            <span className="tp-go">
              <small>{pageNote}</small>
              {pageAction} <span aria-hidden>&rarr;</span>
            </span>
          </span>
          {/* The leaves that turn on the way to the title page, deepest first (k = 1 lies under the
              cover and turns first). Their moments come from the riffle the sound plays
              (lib/page-turn-sound.ts); before any script, a steady run. */}
          {LEAF_KS.map((k) => (
            <span key={k} aria-hidden className="leaf" data-slot={k} style={{ '--k': k } as CSSProperties} />
          ))}
          <div className="front-board">
            <span aria-hidden className="front-inside" />
            <div className="front-cover">
              {coverContent ?? (
                <CoverLettering name={name} language={language} cover={cover} side={side} badge={badge} boardLabel={boardLabel} footer={footer} />
              )}
              <span aria-hidden className="book-face face-sheen" />
              <span aria-hidden className="book-face face-bevel" />
              <span aria-hidden className="book-face face-corner face-corner-t" />
              <span aria-hidden className="book-face face-corner face-corner-b" />
            </div>
          </div>
        </div>
      </Link>
      {children}
    </li>
  )
}

// The cover as the shop prints it: the side and the language badge, the name, the board and
// the publisher's mark with the lesson count.
function CoverLettering({
  name,
  language,
  cover,
  side,
  badge,
  boardLabel,
  footer,
}: Pick<ShelfBookProps, 'name' | 'language' | 'cover' | 'side' | 'badge' | 'boardLabel' | 'footer'>) {
  const long = name.length > 18
  // Three lines on the cover: a size down, so the foot stays above the shelf's edge.
  const veryLong = name.length > 32
  // On a phone's small cover the board makes room for the lines of the name.
  const boardWidth = name.length > 26 ? 'w-3/4' : 'w-[90%]'
  return (
    <>
      {(side || badge) && (
        <span className="smallcaps-garamond flex items-start justify-between gap-1.5 text-caption sm:text-caption text-(--gold)">
          <span>{side}</span>
          {badge && (
            <span lang={language} className="lang-badge">
              {badge}
            </span>
          )}
        </span>
      )}
      <h3
        lang={language}
        className={cn(
          'mt-1 sm:mt-2.5 font-display font-medium leading-[1.04] text-(--cover-ink)',
          veryLong ? 'text-caption sm:text-body' : long ? 'text-caption sm:text-sub' : 'text-body sm:text-title',
        )}
      >
        {name}
      </h3>
      <div className="mt-auto">
        {cover ? (
          <MiniBoard
            fen={cover.fen}
            orientation={cover.player}
            label={boardLabel}
            className={cn('mx-auto sm:w-full rounded-none border-black/35 border-2 sm:border-[3px] shadow-none', boardWidth)}
          />
        ) : (
          <span aria-hidden className={cn('mx-auto block aspect-square sm:w-full border-2 border-(--gold)/40', boardWidth)} />
        )}
        <span className="mt-2 sm:mt-2.5 flex items-center justify-between font-body text-caption sm:text-caption font-medium text-(--gold)">
          <span aria-hidden className="[&_path]:fill-(--gold) [&_svg]:h-3.5 [&_svg]:w-3.5 sm:[&_svg]:h-4 sm:[&_svg]:w-4">
            <BrandSymbol label="" small />
          </span>
          <span aria-hidden>{footer}</span>
        </span>
      </div>
    </>
  )
}
