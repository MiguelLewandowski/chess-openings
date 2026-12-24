'use client'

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

// A cloth-bound book facing out with its cover, as on the landing's shelf and in the library, and
// under the plank its name, at reading size. It is a link to its course. Under the pointer or the keyboard focus (or the tap that
// goes in, the [data-open] its row sets) the book squares up, its cover swings open and its leaves riffle to
// the title page. The motion is CSS (globals.css, "Shelf books"), scoped by a .bookshop ancestor.
// A Client Component for its weight, not for behavior: the server draws it in the HTML, and the
// page's data carries these few props instead of the book's thirty elements a second time.
export interface ShelfBookProps {
  href: string
  // The course's name, without what follows the colon.
  name: string
  // The language the course is written in (the name is in it).
  language: Language
  cloth: Cloth
  cover: CourseCover | null
  // The board's accessible name.
  boardLabel: string
  // Under the name: "de brancas, 15 lições", or "5 de 15" once started.
  note: string
  // The title page's invitation: "Começar", "Continuar". None on the desk, whose button is beside it.
  pageAction?: string
  // Read by screen readers instead of the cover: "Abertura do Bispo, de brancas, 15 lições".
  ariaLabel: string
  // A silk bookmark sticking out of the top: the course is being read.
  ribbon?: boolean
  // Shown open at its title page, which then prints the position (the library's desk). It has no
  // caption: its name is beside it.
  open?: boolean
  // A visitor's link goes through a redirect to the login page; prefetching those redirects
  // made Next reuse one course's redirect for another.
  prefetch?: boolean
  // Replaces the cover's board (the library's blank book); `cloth` then only
  // binds the spine and the back.
  coverContent?: ReactNode
  className?: string
  // Beside the link, never inside it (the library's admin delete button).
  children?: ReactNode
}

export function ShelfBook({
  href,
  name,
  language,
  cloth,
  cover,
  boardLabel,
  note,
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
          {/* The title page, shown once the cover is open. */}
          <span aria-hidden className="title-page">
            {open && cover ? (
              <MiniBoard fen={cover.fen} orientation={cover.player} label="" className="w-full rounded-none border border-(--page-ink) shadow-none" />
            ) : (
              <span className="tp-mark">
                <BrandSymbol label="" small />
              </span>
            )}
            {pageAction && (
              <span className="tp-go">
                {pageAction} <span>&rarr;</span>
              </span>
            )}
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
              {coverContent ?? <CoverPosition cover={cover} boardLabel={boardLabel} />}
              <span aria-hidden className="book-face face-sheen" />
              <span aria-hidden className="book-face face-bevel" />
              <span aria-hidden className="book-face face-corner face-corner-t" />
              <span aria-hidden className="book-face face-corner face-corner-b" />
            </div>
          </div>
        </div>
        {!open && (
          <span aria-hidden className="book-caption">
            <span lang={language} className="block font-display font-semibold text-ink-900">
              {name}
            </span>
            <span className="block text-ink-600">{note}</span>
          </span>
        )}
      </Link>
      {children}
    </li>
  )
}

// The cover as the shop prints it: the course's position in a gilt frame and the publisher's mark.
// No lettering: at the size of a shelf it could not be read, so the name stands under the plank.
function CoverPosition({ cover, boardLabel }: Pick<ShelfBookProps, 'cover' | 'boardLabel'>) {
  return (
    <>
      <div className="my-auto pt-1 sm:pt-2">
        {cover ? (
          <MiniBoard
            fen={cover.fen}
            orientation={cover.player}
            label={boardLabel}
            className="w-full rounded-none border-2 border-black/35 shadow-none sm:border-[3px]"
          />
        ) : (
          <span className="block aspect-square w-full border-2 border-(--gold)/40" />
        )}
      </div>
      <span className="flex justify-center pb-1 [&_path]:fill-(--gold) [&_svg]:h-6 [&_svg]:w-6 sm:pb-2 sm:[&_svg]:h-9 sm:[&_svg]:w-9">
        <BrandSymbol label="" small />
      </span>
    </>
  )
}
