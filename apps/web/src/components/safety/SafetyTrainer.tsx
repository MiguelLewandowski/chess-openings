'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import type { BoardPiece, SafetyAttemptOutcome, SafetyCard, SafetyPieceVerdict } from '@chess-openings/domain'
import { answerSafetyAction, nextSafetyAction } from '@/app/actions/safety.actions'
import type { TrailProgress } from '@chess-openings/domain'
import { PhaseClosedNote, StepGoalNote, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { buttonClasses } from '@/components/ui'
import { NotebookSheet } from '@/components/notebook'
import { SafetyBoard, type SquareMark } from './SafetyBoard'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import type { Locale } from '@/i18n/locales'
import { isTypingTarget } from '@/lib/lesson-reader'
import { answerDelayMs } from '@/lib/mistake-timing'
import { dangerReason, safeReason, safetyArrows } from '@/lib/safety-board'
import { sanToLanguage } from '@/lib/notation-words'
import { boardFromFen } from '@/lib/fen'
import { cn } from '@/lib/cn'

type Phase = 'choosing' | 'checking' | 'done' | 'unsaved'

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// The safety drill, one position after another: the question, the board to tap the pieces on,
// "Check". The API grades the answer and sends back why each piece was or was not in danger;
// the board then draws who takes what.
export function SafetyTrainer({
  initial,
  dueLeft: initialDueLeft,
  trail,
}: {
  initial: SafetyCard | null
  dueLeft: number
  // Opened as a step of the beginner trail: once its goal is met, the way on is the next step.
  trail?: TrailProgress | null
}) {
  const { t, locale } = useI18n()
  const s = t.safety
  const [card, setCard] = useState<SafetyCard | null>(initial)
  const [dueLeft, setDueLeft] = useState(initialDueLeft)
  const [phase, setPhase] = useState<Phase>('choosing')
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [outcome, setOutcome] = useState<SafetyAttemptOutcome | null>(null)
  const attemptId = useRef('')
  const shownAt = useRef(0)
  const nextButton = useRef<HTMLButtonElement>(null)
  const { read: trailRead, refresh: readTrail } = useTrailAdvance(trail)
  const goalMet = (trailRead?.advance.doneSteps.length ?? 0) > 0

  useEffect(() => {
    attemptId.current = crypto.randomUUID()
    shownAt.current = Date.now()
  }, [card])

  const toggle = useCallback((square: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(square)) next.delete(square)
      else next.add(square)
      return next
    })
  }, [])

  const check = useCallback(async () => {
    if (!card) return
    setPhase('checking')
    const squares = [...selected]
    const send = () => answerSafetyAction(card.id, squares, attemptId.current)
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
    try {
      // A quick answer waits out the API's minimum time instead of being refused; one more try
      // (same attempt id, never paid twice) covers a clock a little off.
      await wait(answerDelayMs(shownAt.current, Date.now()))
      const answer = await send().catch(() => wait(1000).then(send))
      if (!answer) throw new Error('no session')
      setOutcome(answer)
      setPhase('done')
      if (answer.result !== 'failed') void readTrail()
    } catch {
      setPhase('unsaved')
    }
  }, [card, selected, readTrail])

  const goNext = useCallback(async () => {
    const next = await nextSafetyAction().catch(() => null)
    setOutcome(null)
    setSelected(new Set())
    setPhase('choosing')
    setDueLeft(next?.dueLeft ?? 0)
    setCard(next?.card ?? null)
  }, [])

  const done = phase === 'done'
  useEffect(() => {
    if (!done) return
    nextButton.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || isTypingTarget(event.target as HTMLElement | null)) return
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return
      event.preventDefault()
      void goNext()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [done, goNext])

  const marks = useMemo(() => {
    const map = new Map<string, SquareMark>()
    if (!outcome) return map
    for (const square of outcome.answer) map.set(square, outcome.missed.includes(square) ? 'missed' : 'found')
    for (const square of outcome.extra) map.set(square, 'extra')
    return map
  }, [outcome])
  const arrows = useMemo(() => (outcome && card ? safetyArrows(outcome, card.kind) : []), [outcome, card])

  if (!card) {
    return (
      <div className="mx-auto max-w-[60ch] py-10 text-center">
        <p className="font-display text-[22px] text-ink-900">{s.noneLeft}</p>
        <Link href="/treino" className={buttonClasses({ size: 'lg', className: 'mt-6' })}>
          {s.backTo}
        </Link>
      </div>
    )
  }

  const question = card.kind === 'threat' && card.lastMove ? format(s.questions.threat, { move: sanToLanguage(card.lastMove.san, locale) }) : s.questions[card.kind]

  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] @4xl:gap-10 @4xl:items-start">
      {/* As in a puzzle, the board sticks under the top bar on a phone while the sheet scrolls; a
          narrower margin there keeps each square a full finger wide (44 px at 390). */}
      <figure className="m-0 flex justify-center min-w-0 sticky top-14 z-[5] -mx-4 px-2 pb-2 bg-surface-app sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:px-0 lg:pb-0 @4xl:static @4xl:mx-0 @4xl:px-0 @4xl:pb-0 @4xl:bg-transparent">
        <div className="w-full max-w-[max(13rem,calc(100dvh-24rem))] @4xl:max-w-[calc(100dvh-13rem)] lg:max-w-[calc(100dvh-10rem)]">
          <SafetyBoard
            fen={card.fen}
            orientation={card.playerColor}
            selected={selected}
            onToggle={toggle}
            disabled={phase !== 'choosing'}
            lastMove={card.lastMove}
            marks={marks}
            arrows={arrows}
          />
        </div>
      </figure>
      <NotebookSheet ruled={false} as="section" className="min-w-0 px-5 pt-4 pb-4 sm:px-8 @4xl:pt-8 @4xl:pb-8">
        <p className="text-[17px] font-semibold text-ink-600">
          {s.kinds[card.kind]}
          <span className="font-normal text-ink-500"> · {s.playAs[card.playerColor]}</span>
        </p>
        <p className="mt-1 font-display font-semibold text-[26px] @4xl:text-[30px] leading-tight text-ink-900">{question}</p>

        <div aria-live="polite" className="mt-4 min-h-[4.5rem]">
          {phase === 'done' && outcome ? (
            <Result outcome={outcome} card={card} t={t} locale={locale} />
          ) : phase === 'unsaved' ? (
            <p className="text-[17px] text-margin-ink">{s.saveFailed}</p>
          ) : (
            <>
              <p className="text-[17px] leading-relaxed text-ink-700">{s.howTo}</p>
              <p className="mt-2 text-[17px] font-semibold text-ink-900">{plural(locale, selected.size, s.marked)}</p>
            </>
          )}
        </div>

        {phase === 'done' ? (
          <div className="mt-6 flex flex-col gap-3">
            {goalMet && (
              <>
                <StepGoalNote read={trailRead} />
                <PhaseClosedNote read={trailRead} />
                <TrailNextButton read={trailRead} className="w-full" />
              </>
            )}
            <button ref={nextButton} type="button" onClick={() => void goNext()} className={buttonClasses({ size: 'lg', variant: goalMet ? 'secondary' : 'primary', className: 'w-full' })}>
              {s.next}
            </button>
            <p className="text-[17px] text-ink-500">
              {s.nextKey}
              {dueLeft > 0 && <> · {plural(locale, dueLeft, s.dueLeft)}</>}
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void check()}
            disabled={phase === 'checking' || selected.size === 0}
            className={buttonClasses({ size: 'lg', className: 'mt-6 w-full' })}
          >
            {phase === 'checking' ? s.checking : phase === 'unsaved' ? s.retry : s.check}
          </button>
        )}

        <p className="mt-8 border-t border-paper-edge pt-3 text-caption text-ink-500">
          <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer" className="hover:text-ink-700 underline-offset-4 hover:underline">
            {s.credit}
          </a>
        </p>
      </NotebookSheet>
    </div>
  )
}

function Result({ outcome, card, t, locale }: { outcome: SafetyAttemptOutcome; card: SafetyCard; t: Messages; locale: Locale }) {
  const s = t.safety
  const rows = boardFromFen(card.fen)
  const bysquare = new Map(outcome.pieces.map((p) => [p.square, p]))
  const name = (square: string) => {
    const piece = rows[8 - Number(square[1])]?.['abcdefgh'.indexOf(square[0])]
    return piece ? format(s.pieceAt, { piece: s.pieces[piece.type], side: s.sides[piece.color], square }) : square
  }
  const the = (piece: BoardPiece) => capitalize(s.thePiece[piece.piece])
  const danger = (p: SafetyPieceVerdict) => {
    const reason = dangerReason(p)
    if (!reason) return ''
    const why =
      reason.kind === 'cheaper'
        ? format(s.cheaper, { attacker: the(reason.attacker), target: s.thePiece[p.piece] })
        : reason.kind === 'undefended'
          ? s.noDefender
          : plural(locale, reason.retakers, s.defenders)
    return [format(s.takenBy, { attacker: the(reason.attacker), from: reason.attacker.square }), why, plural(locale, p.gain, card.kind === 'win' ? s.youWin : s.youLose)].join(' ')
  }
  const safe = (p: SafetyPieceVerdict | undefined) => {
    const reason = safeReason(p)
    if (reason.kind === 'pinned') return format(s.pinned, { blocker: the(reason.blocker), from: reason.blocker.square })
    if (reason.kind === 'king') return s.kingBlocked
    if (reason.kind === 'defended') return format(s.defendedBy, { defender: the(reason.defender), from: reason.defender.square })
    return s.notAttacked
  }

  const lines: { label: string; text: string; tone: 'good' | 'bad' | 'muted' }[] = [
    ...outcome.answer.map((square) => {
      const missed = outcome.missed.includes(square)
      const p = bysquare.get(square)
      return { label: `${missed ? s.missed : s.found} · ${name(square)}`, text: p ? danger(p) : '', tone: missed ? ('bad' as const) : ('good' as const) }
    }),
    ...outcome.extra.map((square) => ({ label: `${s.extra} · ${name(square)}`, text: safe(bysquare.get(square)), tone: 'muted' as const })),
  ]

  return (
    <>
      <p className={cn('font-display text-[22px] @4xl:text-[24px] leading-snug', outcome.result === 'failed' ? 'text-margin-ink' : 'text-accent')}>{s.result[outcome.result]}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {lines.map((line) => (
          <li key={line.label} className={cn('border-l-2 pl-3', line.tone === 'good' && 'border-accent', line.tone === 'bad' && 'border-margin-ink', line.tone === 'muted' && 'border-ink-300')}>
            <p className={cn('text-[17px] font-semibold', line.tone === 'good' && 'text-accent', line.tone === 'bad' && 'text-margin-ink', line.tone === 'muted' && 'text-ink-700')}>{line.label}</p>
            {line.text && <p className="text-[17px] leading-relaxed text-ink-800">{line.text}</p>}
          </li>
        ))}
      </ul>
      {outcome.xpEarned > 0 ? (
        <p className="mt-3 text-[17px] font-semibold text-brass-ink">{format(s.xp, { xp: outcome.xpEarned })}</p>
      ) : (
        outcome.dailyCapReached && <p className="mt-3 text-[17px] text-ink-600">{t.puzzle.rushPlay.dailyCap}</p>
      )}
      <p className="mt-2 text-[17px] text-ink-600">{plural(locale, outcome.intervalDays, s.comesBack)}</p>
      <p className="mt-3 border-l-2 border-accent pl-3 text-[17px] leading-relaxed text-ink-800">
        {s.tip}: {s.tips[card.kind]}
      </p>
    </>
  )
}
