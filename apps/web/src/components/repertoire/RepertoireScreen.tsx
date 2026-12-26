'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useMemo, useState, useTransition, type ReactNode } from 'react'
import { NEW_ANSWERS_PER_DAY, RATING_BANDS, gapPawns, readyOpponents, type PieceColor, type RatingBand, type RepertoireGapDetail, type RepertoirePage, type TaughtBy } from '@chess-openings/domain'
import { chooseBandAction, keepAnswerAction } from '@/app/actions/repertoire.actions'
import { LegalNote } from '@/components/legal/LegalNote'
import { NotebookSheet } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'
import { format, formatDate } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { boardAfter, chesscomText, gapTitle, judgeOwnMove, nextGap, numbered, sourceText, type NextGap } from '@/lib/repertoire'
import { answerOr } from '@/lib/server-action'
import { AnswerChoice, LessonLink } from './AnswerChoice'
import { BoardFigure } from './BoardFigure'
import { OpponentPawns } from './OpponentPawns'

// Only for who asks for it: most visits never read a game.
const GamesReading = dynamic(() => import('./GamesReading'))

const SIDES: readonly PieceColor[] = ['white', 'black']

// The answer just kept: it stays on the board until the student goes on.
interface Kept {
  line: string[]
  san: string
  lesson: TaughtBy | null
}

// What the page puts above the sheet comes from it: `--above` beside the board's column, and on a
// phone `--around`, all that is not the board, and `--below`, the tabs at the bottom.
interface RepertoireScreenProps {
  initial: RepertoirePage
  // False for a visitor: keeping an answer makes them a guest, opening the page does not.
  signedIn: boolean
}

// "My repertoire": what the next opponents will play, and one gap at a time to answer.
export function RepertoireScreen({ initial, signedIn: arrivedSignedIn }: RepertoireScreenProps) {
  const { t, locale } = useI18n()
  const r = t.repertoire
  // The page answers with itself after each move kept, so it lives here and not in the route.
  const [page, setPage] = useState(initial)
  const [signedIn, setSignedIn] = useState(arrivedSignedIn)
  const [side, setSide] = useState(initial.side)
  const [move, setMove] = useState<string | null>(null)
  const [own, setOwn] = useState(false)
  const [kept, setKept] = useState<Kept | null>(null)
  const [resting, setResting] = useState(initial.chosenToday >= NEW_ANSWERS_PER_DAY)
  const [readingGames, setReadingGames] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const { ready, gap, essentialGaps, started } = page[side]
  const asking = kept || resting ? null : gap
  const line = kept?.line ?? asking?.line
  const played = kept?.san ?? move
  const board = useMemo(() => boardAfter([...(line ?? []), ...(played ? [played] : [])]), [line, played])
  // Nobody checked an answer to it yet: the board is the only way to give one.
  const unchecked = asking?.answers.length === 0
  const judged = asking && own && move ? judgeOwnMove(r.own, locale, move, asking) : null
  const next = nextGap(page, side)

  const title = kept
    ? format(r.kept.title, { move: numbered(kept.line.length, kept.san, locale) })
    : resting
      ? format(r.rest.title, { count: page.chosenToday })
      : gap
        ? gapTitle(r, locale, side, gap)
        : page.readAt
          ? format(r.empty.title, { side: r.side.with[side] })
          : r.empty.uncounted

  function open(color: PieceColor) {
    setReadingGames(false)
    setSide(color)
    setKept(null)
    setResting(false)
    startOwnMove(false)
  }

  // Or back to the list: either way nothing is chosen.
  function startOwnMove(starting: boolean) {
    setMove(null)
    setOwn(starting)
    setError(null)
  }

  // A good answer played on the board is the same as picking it from the list.
  function playOnBoard(san: string | null) {
    if (!san || !asking) return
    setError(null)
    setMove(san)
    setOwn(!asking.answers.some((answer) => answer.san === san))
  }

  function chooseBand(band: RatingBand) {
    startTransition(async () => {
      const fresh = await answerOr(chooseBandAction(band), null)
      if (!fresh) return setError(r.keep.failed)
      setPage(fresh)
      setKept(null)
      startOwnMove(false)
    })
  }

  function keep(answered: RepertoireGapDetail, san: string) {
    startTransition(async () => {
      setError(null)
      const result = await answerOr(keepAnswerAction({ color: side, line: answered.line, move: san, source: own ? 'OWN' : 'SUGGESTED', band: page.band }), { ok: false as const, reason: 'failed' as const })
      if (!result.ok) return setError(result.reason === 'too-many-guests' ? t.auth.errors.tooManyGuests : r.keep.failed)
      setPage(result.page)
      setKept({ line: answered.line, san, lesson: answered.answers.find((answer) => answer.san === san)?.taughtBy ?? null })
      setSignedIn(true)
      startOwnMove(false)
    })
  }

  if (readingGames) {
    return (
      <Sheet>
        <GamesReading
          page={page}
          onPage={(fresh) => {
            setPage(fresh)
            setSignedIn(signedIn || fresh.bandSource !== null)
          }}
          onClose={open}
        />
      </Sheet>
    )
  }

  const first = ready.length - 1
  const gamesLink = (
    <button type="button" disabled={pending} onClick={() => setReadingGames(true)} className="link-pen min-h-11 cursor-pointer self-center text-[16px] lg:min-h-0 lg:self-start">
      {r.games.open}
    </button>
  )
  const prepared = readyOpponents(ready)

  return (
    <Sheet>
      <div className="flex flex-col-reverse gap-x-6 gap-y-0.5 lg:flex-row lg:items-start lg:justify-between">
        <h1 aria-live="polite" className="font-display text-[22px] short-phone:text-[21px] font-semibold leading-[1.16] text-balance text-ink-900 lg:min-h-[2.32em] lg:text-[32px] short-desk:text-[28px]">
          {title}
          {asking && <span className="text-ribbon-ink"> {asking.line.length ? r.gap.missing : r.gap.firstMissing}</span>}
        </h1>
        <div className="flex shrink-0 items-center gap-4.5">
          <div role="group" aria-label={r.side.label} className="flex gap-4.5">
            {SIDES.map((color) => (
              <button
                key={color}
                type="button"
                aria-pressed={side === color}
                disabled={pending}
                onClick={() => open(color)}
                className={cn('min-h-11 cursor-pointer border-b-2 text-[18px] lg:min-h-9', side === color ? 'border-ribbon font-semibold text-ink-900' : 'border-transparent text-ink-600 hover:text-ink-900')}
              >
                {r.side[color]}
              </button>
            ))}
          </div>
          <BandChoice band={page.band} disabled={pending} onChoose={chooseBand} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,min(49%,calc(100dvh-182px-var(--above,0px))))_minmax(0,1fr)] lg:items-start lg:gap-[30px] [@media(min-width:1600px)_and_(min-height:900px)]:grid-cols-[minmax(0,58%)_minmax(0,1fr)]">
        {/* With no list to choose from, the board on a phone takes the room the list leaves. */}
        <BoardFigure board={board} side={side} label={title} onPlay={asking && !move && !pending ? playOnBoard : undefined} className={unchecked ? 'max-lg:[--list:100px]' : undefined} />

        <div className="flex min-w-0 flex-col gap-2 short-phone:gap-1.5">
          <OpponentPawns
            ready={ready}
            gap={asking}
            label={format(asking ? r.pawns.label : r.pawns.labelReady, { ready: prepared, moves: first, missing: asking ? gapPawns(ready, asking).pawns.length : 0 })}
          />
          <p className="text-[16px] leading-snug text-ink-600 max-lg:hidden">{format(r.pawns.legend, { moves: first })}</p>
          {asking && !started && <p className="text-center text-[16px] leading-tight text-ink-600 lg:hidden">{r.pawns.legendShort}</p>}

          {asking && (
            <>
              {!asking.essential && <p className="text-[16px] leading-snug text-ink-600 max-lg:hidden short-desk:hidden">{r.gap.uncommon}</p>}
              {own || unchecked ? <OwnMove gap={asking} move={move} /> : <AnswerChoice gap={asking} chosen={move} onChoose={setMove} signedIn={signedIn} />}
              {error && <Problem>{error}</Problem>}
              {/* On a phone the button is always in sight, whatever the title and the answers take. */}
              <div className="contents lg:flex lg:flex-wrap lg:items-center lg:gap-x-4.5">
                {(move || !unchecked) && (
                  <>
                    {/* The paper behind it: a button still off is half transparent, and the answers pass under it.
                        On the lowest phones it only holds its place once there is a move to keep, or it would hide the answers. */}
                    <div className={cn('max-lg:bottom-(--below) max-lg:z-[4] max-lg:-mb-2 max-lg:bg-paper max-lg:pb-2', move ? 'max-lg:sticky' : '[@media(max-width:1023.98px)_and_(min-height:700px)]:sticky')}>
                      <button type="button" disabled={!move || pending} onClick={() => move && keep(asking, move)} className={buttonClasses({ size: 'lg', className: 'max-lg:w-full' })}>
                        {move ? (pending ? r.keep.saving : format(judged?.verdict === 'costly' ? r.keep.anyway : r.keep.play, { move: numbered(asking.line.length, move, locale) })) : r.keep.choose}
                      </button>
                    </div>
                    <button type="button" disabled={pending} onClick={() => startOwnMove(!own)} className="link-pen min-h-11 cursor-pointer self-center text-[16px]">
                      {unchecked ? r.own.another : own ? r.own.back : r.own.play}
                    </button>
                  </>
                )}
              </div>
              {!signedIn && <LegalNote />}
              <div className="contents lg:flex lg:flex-wrap lg:items-baseline lg:gap-x-6">
                {page.readAt && <Source games={asking.games} band={page.band} readAt={page.readAt} />}
                {gamesLink}
              </div>
            </>
          )}

          {kept && <AfterKeeping lesson={kept.lesson} done={essentialGaps === 0} newGuest={!arrivedSignedIn} />}
          {!asking && !kept && <p className="text-[18px] leading-snug">{resting ? r.rest.detail : page.readAt ? r.empty.detail : r.empty.uncountedDetail}</p>}
          {!asking && error && <Problem>{error}</Problem>}
          {!asking && (kept || resting) && <WayOn next={next} onNext={open} />}
          {!asking && !kept && gamesLink}
        </div>
      </div>
    </Sheet>
  )
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <NotebookSheet ruled={false} as="section" className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-2 px-3.5 pt-2 pb-3 lg:gap-3.5 lg:px-8 lg:py-4.5">
      {children}
    </NotebookSheet>
  )
}

// The band in both sites' numbers, since most people know theirs in only one of them. The select
// lies over the two lines: a closed one shows a single line, cut on a phone.
function BandChoice({ band, disabled, onChoose }: { band: RatingBand; disabled: boolean; onChoose: (band: RatingBand) => void }) {
  const b = useI18n().t.repertoire.band
  const inChesscom = chesscomText(b, band)
  return (
    <div className="relative flex min-h-11 items-center gap-2 text-[16px] leading-tight max-lg:ml-auto has-focus-visible:outline-2 has-focus-visible:outline-(--focus) lg:min-h-9">
      <span aria-hidden className="text-ink-600 max-lg:hidden">{b.label}</span>
      <span aria-hidden>
        <span className="text-pen underline underline-offset-4">Lichess {b.names[band]}</span>
        {inChesscom && <span className="block pt-0.5 text-ink-600">Chess.com {inChesscom}</span>}
      </span>
      <select
        aria-label={b.label}
        value={band}
        disabled={disabled}
        onChange={(event) => onChoose(event.target.value as RatingBand)}
        className="absolute inset-0 w-full cursor-pointer bg-paper text-ink-900 opacity-0"
      >
        {RATING_BANDS.map((other) => {
          const there = chesscomText(b, other)
          return (
            <option key={other} value={other}>
              Lichess {b.names[other]}
              {there && ` · Chess.com ${there}`}
            </option>
          )
        })}
      </select>
    </div>
  )
}

function Problem({ children }: { children: string }) {
  return (
    <p role="alert" className="text-[16px] leading-snug text-ribbon-ink">
      {children}
    </p>
  )
}

function OwnMove({ gap, move }: { gap: RepertoireGapDetail; move: string | null }) {
  const { t, locale } = useI18n()
  return (
    <div aria-live="polite" className="border-y border-paper-edge py-2.5 text-[18px] leading-[1.3]">
      {move ? (
        <>
          <span className="block font-display text-[24px] font-semibold leading-tight">{numbered(gap.line.length, move, locale)}</span>
          {judgeOwnMove(t.repertoire.own, locale, move, gap).text}
        </>
      ) : (
        gap.answers.length ? t.repertoire.own.onBoard : t.repertoire.answers.none
      )}
    </div>
  )
}

function Source({ games, band, readAt }: { games: number; band: RatingBand; readAt: string }) {
  const { t, locale } = useI18n()
  const date = formatDate(locale, readAt, { dateStyle: 'long', timeZone: 'UTC' })
  return (
    <details className="lg:open:basis-full text-[16px] leading-[1.35] text-ink-600">
      <summary className="cursor-pointer list-none max-lg:py-2.5 max-lg:text-center underline underline-offset-4 [&::-webkit-details-marker]:hidden">{t.repertoire.source.title}</summary>
      <p className="mt-1.5">{sourceText(t.repertoire, locale, { games, band, date })}</p>
    </details>
  )
}

function AfterKeeping({ lesson, done, newGuest }: { lesson: TaughtBy | null; done: boolean; newGuest: boolean }) {
  const { t } = useI18n()
  const k = t.repertoire.kept
  return (
    <div className="space-y-1.5 text-[18px] leading-[1.3]">
      <p className="font-display text-[22px] font-semibold italic text-accent">{k.practice}</p>
      {done && <p>{k.nothingLeft}</p>}
      {lesson && (
        <p>
          <LessonLink lesson={lesson} signedIn>
            {format(lesson.locked ? k.lessonPaid : k.lesson, { lesson: lesson.title })}
          </LessonLink>
        </p>
      )}
      {newGuest && (
        <p className="text-[16px] text-ink-600">
          {t.common.guest.saveBody}{' '}
          <Link href="/register" className="link-pen">
            {t.common.guest.save}
          </Link>
        </p>
      )}
    </div>
  )
}

// A few answers a day: past that the button closes the page, and going on is only a link.
function WayOn({ next, onNext }: { next: NextGap | null; onNext: (side: PieceColor) => void }) {
  const k = useI18n().t.repertoire.kept
  if (next && !next.enough) {
    return (
      <button type="button" onClick={() => onNext(next.side)} className={buttonClasses({ size: 'lg', className: 'lg:self-start' })}>
        {k.next}
      </button>
    )
  }
  return (
    <div className="flex flex-col items-center gap-x-4.5 lg:flex-row">
      <Link href="/painel" className={buttonClasses({ size: 'lg', className: 'no-underline max-lg:w-full' })}>
        {k.done}
      </Link>
      {next && (
        <button type="button" onClick={() => onNext(next.side)} className="link-pen min-h-11 cursor-pointer text-[16px]">
          {k.oneMore}
        </button>
      )}
    </div>
  )
}
