'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { puzzleResult, STARTING_FEN, type RepertoireAttemptOutcome, type RepertoireCard } from '@chess-openings/domain'
import { answerOwnMoveAction, nextOwnMoveAction } from '@/app/actions/repertoire.actions'
import { KeyboardMove } from '@/components/chess/KeyboardMove'
import { DrillAction } from '@/components/drill/DrillStage'
import { PuzzleStage } from '@/components/puzzle/PuzzleStage'
import { HintButton } from '@/components/puzzle/PuzzleTrainer'
import { buttonClasses } from '@/components/ui'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { isTypingTarget } from '@/lib/lesson-reader'
import { answerDelayMs } from '@/lib/mistake-timing'
import { sanToLanguage } from '@/lib/notation-words'
import { lineText, practiceTree } from '@/lib/repertoire'
import { reviewedTodayCookie } from '@/lib/review-session'
import { sendTwice } from '@/lib/server-action'
import { useGameStore } from '@/store/GameStore'

type Phase = 'playing' | 'saving' | 'done' | 'unsaved'

// The moves the student chose, one after another until none is due: each is played from the first
// move of the game, because that is how it comes up. Then the way on, to the lessons of the day.
export function OwnMoveTrainer({ initial, dueLeft: initialDueLeft, userId, lessonsHref }: {
  initial: RepertoireCard | null
  dueLeft: number
  userId: string
  // The first lesson of today's session; null when these moves are the whole of it.
  lessonsHref: string | null
}) {
  const { t, locale } = useI18n()
  const p = t.repertoire.practice
  const [card, setCard] = useState(initial)
  const [dueLeft, setDueLeft] = useState(initialDueLeft)
  const [phase, setPhase] = useState<Phase>('playing')
  const [outcome, setOutcome] = useState<RepertoireAttemptOutcome | null>(null)
  const [noAnswer, setNoAnswer] = useState(false)
  const attemptId = useRef('')
  const shownAt = useRef(0)
  const onward = useRef<HTMLButtonElement & HTMLAnchorElement>(null)

  const setupExercise = useGameStore((s) => s.setupExercise)
  usePracticeSounds()
  useOpponentReveal()

  useEffect(() => {
    if (!card) return
    attemptId.current = crypto.randomUUID()
    shownAt.current = Date.now()
    setupExercise(STARTING_FEN, practiceTree(card), { exerciseId: card.id, playerColor: card.color })
  }, [card, setupExercise])

  // The line is played: the answer goes to the API, once per card (the attempt id is the guard).
  const saved = useRef('')
  useEffect(
    () =>
      useGameStore.subscribe((next, prev) => {
        if (!card || next.status !== 'completed' || prev.status === 'completed' || next.exerciseId !== card.id) return
        if (saved.current === attemptId.current) return
        saved.current = attemptId.current
        const { mistakes, pieceHints, revealedMoves } = next
        setPhase('saving')
        const attempt = attemptId.current
        new Promise((resolve) => setTimeout(resolve, answerDelayMs(shownAt.current, Date.now())))
          .then(() => sendTwice(() => answerOwnMoveAction(card.id, { mistakes, pieceHints, revealedMoves }, attempt)))
          .then((answer) => {
            if (!answer) throw new Error('no session')
            document.cookie = reviewedTodayCookie(document.cookie, userId, card.id, new Date())
            setOutcome(answer)
            setPhase('done')
          })
          .catch(() => setPhase('unsaved'))
      }),
    [card, userId],
  )

  const goNext = useCallback(async () => {
    setNoAnswer(false)
    const next = await nextOwnMoveAction().catch(() => null)
    // No answer is not the end of the list: the screen stays, and the button asks again.
    if (!next) return setNoAnswer(true)
    setOutcome(null)
    setPhase('playing')
    setDueLeft(next.dueLeft)
    setCard(next.card)
  }, [])

  const finished = phase === 'done' || phase === 'unsaved'
  useEffect(() => {
    if (!finished) return
    onward.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || isTypingTarget(event.target as HTMLElement | null)) return
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return
      event.preventDefault()
      onward.current?.click()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [finished])

  const wayOn = lessonsHref ? { href: lessonsHref, label: p.lessons } : { href: '/painel', label: p.today }

  if (!card) {
    return (
      <div className="mx-auto max-w-[60ch] py-10 text-center">
        <p className="font-display text-[22px] text-ink-900">{p.none}</p>
        <Link href={lessonsHref ?? '/repertorio'} className={buttonClasses({ size: 'lg', className: 'mt-6' })}>
          {lessonsHref ? p.lessons : p.back}
        </Link>
      </div>
    )
  }

  return (
    <PuzzleStage credit={false}>
      {finished ? (
        <p className="font-display text-[22px] font-semibold leading-tight text-ink-900 @4xl:text-[30px]">{lineText([...card.line, card.san], locale)}</p>
      ) : (
        <p className="text-[17px] font-semibold text-ink-600">
          {p.source}
          <span className="font-normal text-ink-500"> · {t.repertoire.side[card.color]}</span>
        </p>
      )}

      <Status phase={phase} outcome={outcome} card={card} />

      {finished ? (
        <>
          <DrillAction className="mt-2 @4xl:mt-4">
            {noAnswer && <p role="alert" className="mb-2 text-[17px] text-margin-ink">{t.errors.noAnswer}</p>}
            {dueLeft > 0 ? (
              <button ref={onward} type="button" onClick={() => void goNext()} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
                {noAnswer ? t.errors.route.retry : p.next}
              </button>
            ) : (
              <Link ref={onward} href={wayOn.href} className={buttonClasses({ size: 'lg', className: 'w-full no-underline' })}>
                {wayOn.label}
              </Link>
            )}
          </DrillAction>
          <p className="text-[17px] text-ink-500">
            <span className="[@media(pointer:coarse)]:hidden">
              {p.nextKey}
              {dueLeft > 0 && ' · '}
            </span>
            {dueLeft > 0 && plural(locale, dueLeft, p.left)}
          </p>
        </>
      ) : (
        <HintButton disabled={phase !== 'playing'} />
      )}

      {phase === 'playing' && <KeyboardMove />}
    </PuzzleStage>
  )
}

function Status({ phase, outcome, card }: { phase: Phase; outcome: RepertoireAttemptOutcome | null; card: RepertoireCard }) {
  const { t, locale } = useI18n()
  const p = t.repertoire.practice
  const { status, mistakes, pieceHints, revealedMoves, hintLevel, exerciseMoves, currentNodeId } = useGameStore()
  const result = outcome?.result ?? puzzleResult({ mistakes, pieceHints, revealedMoves })

  let line: { text: string; tone?: 'good' | 'bad' }
  let after: string | null = null
  if (phase !== 'playing') {
    line = { text: p.result[result], tone: result === 'failed' ? 'bad' : 'good' }
    after = phase === 'saving' ? p.saving : phase === 'unsaved' || !outcome ? p.unsaved : plural(locale, outcome.intervalDays, p.comesBack)
  } else if (hintLevel === 2) {
    // The arrow alone would leave out whoever does not see the board.
    const move = exerciseMoves.find(({ parentId }) => parentId === currentNodeId)
    line = { text: format(p.revealed, { move: move ? sanToLanguage(move.san, locale) : '' }) }
  } else if (status === 'error') {
    line = { text: p.wrong, tone: 'bad' }
  } else {
    line = { text: p.play[card.color] }
  }

  return (
    <div aria-live="polite" className="mt-1 min-h-[3.75rem] @4xl:mt-4 @4xl:min-h-[4.5rem]">
      <p className={cn('font-display text-[22px] leading-snug @4xl:text-[26px]', line.tone === 'good' ? 'text-accent' : line.tone === 'bad' ? 'text-margin-ink' : 'text-ink-900')}>{line.text}</p>
      {after && <p className="mt-0.5 text-[17px] leading-relaxed text-ink-900 @4xl:mt-2">{after}</p>}
    </div>
  )
}
