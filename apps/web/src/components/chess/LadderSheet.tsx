'use client'

import { Fragment, useEffect, useRef, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { LadderPlace } from '@chess-openings/domain'
import { NotebookSheet } from '@/components/notebook'
import { Button } from '@/components/ui'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { aheadWords, armyRows, armyWords, type ArmyRole } from '@/lib/ladder'
import { opponentKey } from '@/lib/sparring-bot'

const PIECE_NAME: Record<ArmyRole, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
// All the pieces that arrive are in ink within 600 ms: the last one starts at 300.
const LAST_ARRIVAL_MS = 300

// A sentence never breaks to leave one word of the next behind it.
export function Sentences({ children }: { children: string }) {
  return children.split(/(?<=[.!]) /).map((sentence, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="inline-block">{sentence}</span>
    </Fragment>
  ))
}

// Bento's sixteen pieces as they stand on the board: in ink the ones he has, in pencil the ones to
// come (a short phone has room only for the words). With `from`, the rung before, the new ones go from pencil to ink, one by one.
export function BentoArmy({ rung, from, className }: { rung: number; from?: number; className?: string }) {
  const rows = armyRows(rung, from)
  const arriving = rows.flat().filter((piece) => piece.state === 'arrives').length
  return (
    <div aria-hidden className={cn('army grid w-fit [@media(max-width:639px)_and_(max-height:780px)]:hidden', className)}>
      {rows.flat().map((piece, i, all) => {
        const order = all.slice(0, i).filter((other) => other.state === 'arrives').length
        return (
          // eslint-disable-next-line @next/next/no-img-element -- tiny static SVGs, no optimization to gain
          <img
            key={i}
            src={`/pieces/cburnett/b${PIECE_NAME[piece.role]}.svg`}
            alt=""
            data-state={piece.state}
            style={piece.state === 'arrives' ? ({ '--arrives': `${Math.round((order / Math.max(1, arriving - 1)) * LAST_ARRIVAL_MS)}ms` } as CSSProperties) : undefined}
            className="army-piece aspect-square w-full"
          />
        )
      })}
    </div>
  )
}

// The page beside the board before a game of the ladder: what Bento has, what he gets with the
// wins, and one button.
export function LadderSheet({
  place,
  back,
  otherHref,
  takeFocus,
  onPlay,
}: {
  place: LadderPlace
  back: { href: string; label: string }
  otherHref: string
  takeFocus: boolean
  onPlay: () => void
}) {
  const { t } = useI18n()
  const m = t.gameEnd.ladder
  const first = place.rung === 0
  const titled = first && !place.hasWon
  const green = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (takeFocus) green.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [takeFocus])

  return (
    <NotebookSheet
      as="section"
      className="flex flex-col p-0! px-4! pt-2.5! pb-1! before:hidden max-lg:bg-none [--nb-margin:20px] lg:h-full lg:pt-8! lg:pr-6! lg:pb-1! lg:pl-[42px]! supports-[height:round(down,1px,1px)]:lg:h-[round(down,100%,36px)]"
    >
      <Link href={back.href} className="flex items-center gap-1.5 self-start text-[17px] leading-9 text-ink-600 hover:text-ink-900 max-sm:hidden">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {back.label}
      </Link>
      <h1
        className={cn(
          'font-display text-[26px] font-semibold leading-8 tracking-[-0.01em] text-ink-900 text-balance lg:mt-8 lg:pb-1 lg:text-[34px] lg:font-medium lg:leading-9',
          // On a phone Bento's name is already above the board.
          !titled && 'max-sm:sr-only',
        )}
      >
        {titled ? m.firstTitle : format(t.chess.sparring.against, { opponent: t.chess.sparring.opponents[opponentKey(place.level)] })}
      </h1>
      {!first && (
        <>
          <p className="sr-only">{armyWords(t, place)}</p>
          <BentoArmy rung={place.rung} className="mx-0.5 mt-1 grid-cols-[repeat(8,24px)] lg:mt-9 lg:grid-cols-[repeat(8,36px)]" />
        </>
      )}
      <p className={cn('text-[18px] leading-6 text-ink-800 lg:text-[20px] lg:leading-9', first ? 'mt-1 lg:mt-9' : 'mt-1.5 lg:mt-9')}>
        <Sentences>{(first ? m.first : aheadWords(t, place)) ?? ''}</Sentences>
      </p>
      <div className="flex flex-col lg:mt-auto">
        <div ref={green} className="pt-2 pb-0.5 lg:py-3">
          <Button size="lg" data-go className="w-full max-lg:h-11!" onClick={onPlay}>
            {m.play}
          </Button>
        </div>
        <div className="flex flex-wrap justify-between gap-x-5 lg:min-h-9">
          <Link href={otherHref} className="link-pen inline-flex min-h-9 items-center text-[17px]">
            {m.other}
          </Link>
          <Link href={back.href} className="link-pen inline-flex min-h-10 items-center text-[17px] sm:hidden">
            {back.label}
          </Link>
        </div>
      </div>
    </NotebookSheet>
  )
}
