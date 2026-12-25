'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { isBotRung, type LadderPlace, type SparringReward } from '@chess-openings/domain'
import { NotebookSheet } from '@/components/notebook'
import { PhaseClosedNote, TrailNextButton, type TrailRead } from '@/components/trail/TrailNext'
import { Button } from '@/components/ui'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { cn } from '@/lib/cn'
import { endLessons, engineLessons, keptEveryPiece, wayOn, type EndLesson } from '@/lib/game-end'
import { armyWords, changeWords } from '@/lib/ladder'
import type { Ply, SparringColor, SparringOutcome } from '@/lib/sparring'
import { opponentKey, type GameLevelKey } from '@/lib/sparring-bot'
import { TRAIL_PATH, trailFollowHref, trailFollowPath } from '@/lib/trail'
import { GameBookNoteText } from './GameBookNoteText'
import { BentoArmy, Sentences } from './LadderSheet'
import { SparringRewardNote, type ReviewState } from './SparringReview'

// What the game was worth to the trail: null outside it, or while the API has not answered.
export type TrailGame = 'counted' | 'not-counted' | 'unsaved' | null

// The engine reads the game after the result is on the screen. Past this, nobody waits for it.
const PATIENCE_MS = 20_000

const NONE: EndLesson[] = []

// What the board alone says of a finished game, in the same render that ends it.
export function useBoardLessons(plies: Ply[], player: SparringColor, result: SparringOutcome['result'] | null, reason: SparringOutcome['reason'] | null): { found: EndLesson[]; praise: boolean } {
  return useMemo(() => {
    const found = result && reason ? endLessons(plies, player, { result, reason }) : NONE
    return { found, praise: result === 'win' && found.length === 0 && keptEveryPiece(plies, player) }
  }, [plies, player, result, reason])
}

// The lessons of a game the plain rules had nothing to say about, once the engine has read it; none
// until then, and for good when it is late: nothing changes on the page after that. `review` is null
// when the engine is not asked.
export function useEngineLessons(review: ReviewState | null, plies: Ply[]): EndLesson[] {
  const [late, setLate] = useState<Ply[] | null>(null)
  const ready = review?.stage === 'ready'
  const waiting = review !== null && !ready
  useEffect(() => {
    if (!waiting) return
    const id = window.setTimeout(() => setLate(plies), PATIENCE_MS)
    return () => window.clearTimeout(id)
  }, [waiting, plies])
  const costly = ready ? review.costly : null
  const lessons = useMemo(() => (costly ? engineLessons(costly) : NONE), [costly])
  return late === plies ? NONE : lessons
}

// "o Bento" opens a sentence as "O Bento".
const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

// What happened, in one or two short sentences.
export function endWords(t: Messages, outcome: SparringOutcome, level: GameLevelKey, firstWin = false): { title: string; why: string | null } {
  const { result, why } = t.gameEnd
  const { reason } = outcome
  if (reason === 'checkmate' || reason === 'resigned') {
    const title = reason === 'resigned' ? result.resigned : outcome.result === 'win' ? (firstWin ? result.firstMate : result.mate) : result.mated
    return { title: format(title, { opponent: capital(t.chess.sparring.opponents[opponentKey(level)]) }), why: null }
  }
  return { title: result[reason], why: why[reason] }
}

const NOTE = 'text-[17px] leading-6 text-ink-700 lg:leading-9'
const LINK = 'link-pen inline-flex min-h-10 items-center text-left text-[17px] sm:min-h-9 cursor-pointer'

// The page beside the last position: what happened, the move worth going back to, one green button
// and the other ways in words. Nothing covers the board, and what arrives late takes room already
// kept for it.
export function GameEnd({
  words,
  outcome,
  lessons,
  praise,
  reward,
  trailGame,
  onTrail,
  ladder,
  change,
  trailRead,
  aidedWin,
  back,
  changeOpponentHref,
  takeFocus,
  onRedo,
  onRestart,
  onWhole,
  onRetrySave,
}: {
  words: { title: string; why: string | null }
  outcome: SparringOutcome
  // The first is told; the second waits for "it was not this".
  lessons: readonly EndLesson[]
  // A won game with no lesson, where no piece was left to be taken.
  praise: boolean
  reward: SparringReward | 'failed' | null
  trailGame: TrailGame
  onTrail: boolean
  // A game of the ladder; `withHelp`: won, but with help, so Bento stays as he is.
  ladder: { withHelp: boolean } | null
  // The rung this game moved the student to.
  change: { from: number; place: LadderPlace } | null
  trailRead: TrailRead | null
  aidedWin: boolean
  back: { href: string; label: string; lesson: boolean }
  changeOpponentHref: string
  takeFocus: boolean
  onRedo: (index: number) => void
  onRestart: () => void
  onWhole: () => void
  onRetrySave: () => Promise<unknown>
}) {
  const { t, locale } = useI18n()
  const m = t.gameEnd
  const [refused, setRefused] = useState(0)
  const lesson = refused < 2 ? (lessons[refused] ?? null) : null
  const way = wayOn({ result: outcome.result, lesson, onTrail, counts: trailGame === null ? null : trailGame === 'counted', onLadder: ladder !== null })
  const bookNote = reward !== null && reward !== 'failed' ? (reward.book ?? null) : null

  // Enter answers with the green button. It is another element when the win turns out not to count:
  // the focus goes with it, unless the student took it elsewhere.
  const green = useRef<HTMLDivElement>(null)
  const held = useRef(takeFocus)
  useEffect(() => {
    if (!held.current || (document.activeElement && document.activeElement !== document.body && !green.current?.contains(document.activeElement))) return
    green.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
  }, [way])

  // The other lesson, or none; the link goes away under the finger, so the focus goes to the button.
  const refuse = () => {
    setRefused(refused + 1)
    if (!lessons[refused + 1] || refused > 0) green.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
  }

  const redo = t.chess.sparring.review.redo
  const won = outcome.result === 'win'
  // The first win of all is enough to go up: the title says it.
  const twoInARow = change !== null && change.place.rung > change.from && change.from > 0
  // A move to look at already says what to do; without one, an encouragement.
  const tryAgain = !lesson && outcome.result === 'loss' && (change !== null || ladder !== null) && m.ladder.tryAgain
  const gained = change && change.place.rung > change.from && isBotRung(change.place.rung) ? change : null
  const trailNote =
    trailGame === 'counted' ? <PhaseClosedNote read={trailRead} className="leading-6! lg:leading-9!" /> : trailGame === 'not-counted' && (won || !ladder) ? <p className={NOTE}>{t.trail.gameNotCounted}</p> : null
  return (
    <NotebookSheet
      as="section"
      className="flex flex-col p-0! px-4! pt-2.5! pb-1! before:hidden max-lg:bg-none [--nb-margin:20px] lg:h-full lg:pt-8! lg:pr-6! lg:pb-1! lg:pl-[42px]! supports-[height:round(down,1px,1px)]:lg:h-[round(down,100%,36px)]"
    >
      <Link href={back.href} className="flex items-center gap-1.5 self-start text-[17px] leading-9 text-ink-600 hover:text-ink-900 max-sm:hidden">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {back.label}
      </Link>
      <h1 className="font-display text-[24px] font-semibold leading-7 tracking-[-0.01em] text-ink-900 text-balance lg:mt-8 lg:pb-1 lg:text-[31px] lg:font-medium lg:leading-9">
        <Sentences>{words.title}</Sentences>
      </h1>
      {words.why && <p className="text-[18px] leading-6 text-ink-800 lg:text-[20px] lg:leading-9">{words.why}</p>}
      {aidedWin && <p className={NOTE}>{t.trail.wonWithHelp}</p>}
      {ladder?.withHelp && <p className={NOTE}>{m.ladder.withHelp}</p>}
      {/* In a game that was won the way back to the move comes after the sentence: one line more. */}
      <div role="status" className={cn('mt-1 text-[18px] leading-6 text-ink-800 lg:mt-9 lg:min-h-27 lg:text-[20px] lg:leading-9', won && !aidedWin ? 'min-h-18' : 'min-h-12')}>
        {won && trailNote}
        {change && <p className="motion-safe:animate-[fade-in_420ms_ease-out]">
            {/* A phone has one line for it above the pieces, and the title already says who won. */}
            {twoInARow && <span className={cn('inline-block', gained && 'max-sm:sr-only')}>{t.gameEnd.ladder.twoInARow}</span>} <Sentences>{[changeWords(t, change.from, change.place), tryAgain].filter(Boolean).join(' ')}</Sentences>
          </p>}
        {/* The prize: the pieces he gets, one by one. It takes the place of the lesson of the game. */}
        {gained && (
          <>
            <p className="sr-only">{armyWords(t, gained.place)}</p>
            <BentoArmy rung={gained.place.rung} from={gained.from} className="mx-0.5 mt-1 grid-cols-[repeat(8,22px)] lg:my-0 lg:grid-cols-[repeat(8,36px)]" />
          </>
        )}
        {!change && tryAgain && <p>{tryAgain}</p>}
        {lesson && !gained && (
          <p key={lesson.index} className="motion-safe:animate-[fade-in_420ms_ease-out]">
            <span className="text-balance lg:block">
              {format(won && lesson.kind === 'missed-mate' ? m.mateSooner : m.lessons[lesson.kind], {
                number: formatNumber(locale, lesson.moveNumber),
                mine: lesson.piece ? m.mine[lesson.piece] : '',
                theirs: lesson.piece ? t.chess.sparring.review.pieces[lesson.piece] : '',
              })}
            </span>{' '}
            {way !== 'redo' && (
              <button type="button" onClick={() => onRedo(lesson.index)} className="link-pen mr-4 cursor-pointer">
                {redo}
              </button>
            )}
            <button type="button" onClick={refuse} className="cursor-pointer whitespace-nowrap text-[16px] leading-none text-ink-600 underline decoration-ink-400 underline-offset-4 hover:text-ink-900">
              {m.notThis}
            </button>
          </p>
        )}
        {praise && !gained && <p className="text-balance">{m.praise}</p>}
      </div>

      <div className="flex flex-col lg:mt-auto">
        {/* They arrive after the result: above the button on a computer, where the page grows upwards,
            and below everything on a phone, so the button never moves under the finger. */}
        <div className="max-lg:order-last">
          {!won && trailNote}
          <SparringRewardNote reward={reward} kind="game" onRetry={onRetrySave} />
          {bookNote && <GameBookNoteText note={bookNote} onRedo={onRedo} />}
        </div>
        <div ref={green} className="pt-2 pb-1 lg:py-3">
          {way === 'next' ? (
            <TrailNextButton read={trailRead} className="w-full px-3! max-lg:min-h-11!" />
          ) : (
            <Button size="lg" data-go className="w-full max-lg:h-11!" onClick={() => (way === 'redo' && lesson ? onRedo(lesson.index) : onRestart())}>
              {way === 'redo' ? redo : m.again}
            </Button>
          )}
        </div>
        {/* The last one only appears beside another green button: the others never move. */}
        <div className="flex flex-wrap gap-x-5 lg:min-h-27 lg:flex-col lg:items-start">
          <button type="button" onClick={onWhole} className={LINK}>
            <Words full={m.whole.full} short={m.whole.short} />
          </button>
          {onTrail ? (
            way !== 'next' && <TrailLink read={trailRead} counted={trailGame === 'counted'} />
          ) : (
            <Link href={changeOpponentHref} className={cn(LINK, back.lesson && 'max-sm:hidden')}>
              <Words full={t.chess.sparring.game.changeOpponent} short={t.chess.sparring.game.short.changeOpponent} />
            </Link>
          )}
          {back.lesson && (
            <Link href={back.href} className={cn(LINK, 'sm:hidden')}>
              {back.label}
            </Link>
          )}
          {way !== 'again' && (
            <button type="button" onClick={onRestart} className={LINK}>
              {m.again}
            </button>
          )}
        </div>
      </div>
    </NotebookSheet>
  )
}

// The next step in words, when the green button is the move to redo.
function TrailLink({ read, counted }: { read: TrailRead | null; counted: boolean }) {
  const { t } = useI18n()
  return (
    <Link href={!counted ? TRAIL_PATH : read ? trailFollowHref(read.advance.next) : trailFollowPath(null)} prefetch={false} className={LINK}>
      {counted ? t.trail.next : t.trail.seeTrail}
    </Link>
  )
}

function Words({ full, short }: { full: string; short: string }) {
  return (
    <>
      <span className="max-sm:hidden">{full}</span>
      <span className="sm:hidden">{short}</span>
    </>
  )
}
