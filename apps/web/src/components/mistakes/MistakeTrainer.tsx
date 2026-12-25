'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { puzzleResult, type GameMistakeAttemptOutcome, type GameMistakeCard } from '@chess-openings/domain'
import { useGameStore } from '@/store/GameStore'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'
import { answerMistakeAction, nextMistakeAction } from '@/app/actions/mistakes.actions'
import { buttonClasses } from '@/components/ui'
import { KeyboardMove } from '@/components/chess/KeyboardMove'
import { PuzzleStage } from '@/components/puzzle/PuzzleStage'
import { HintButton } from '@/components/puzzle/PuzzleTrainer'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { isTypingTarget } from '@/lib/lesson-reader'
import { PLATFORM_LABEL } from '@/lib/diagnosis'
import { mistakeTree } from '@/lib/mistake-card'
import { answerDelayMs } from '@/lib/mistake-timing'
import { sanToLanguage } from '@/lib/notation-words'
import { cn } from '@/lib/cn'

type Phase = 'playing' | 'saving' | 'done' | 'unsaved'

// The cards made from the student's own mistakes, one after another until none is due: the
// position before the bad move, "find the better move", the same board, hints and keyboard input
// as a puzzle. After the answer, what the mistake was, a habit for the next game, when the card
// comes back and the link to the game.
export function MistakeTrainer({ initial, dueLeft: initialDueLeft }: { initial: GameMistakeCard | null; dueLeft: number }) {
  const { t, locale } = useI18n()
  const m = t.mistakes.trainer
  const [card, setCard] = useState<GameMistakeCard | null>(initial)
  const [dueLeft, setDueLeft] = useState(initialDueLeft)
  const [phase, setPhase] = useState<Phase>('playing')
  const [outcome, setOutcome] = useState<GameMistakeAttemptOutcome | null>(null)
  const [noAnswer, setNoAnswer] = useState(false)
  const attemptId = useRef<string>('')
  const shownAt = useRef(0)
  const nextButton = useRef<HTMLButtonElement>(null)

  const setupExercise = useGameStore((s) => s.setupExercise)
  usePracticeSounds()

  useEffect(() => {
    if (!card) return
    attemptId.current = crypto.randomUUID()
    shownAt.current = Date.now()
    setupExercise(card.fen, mistakeTree(card), { exerciseId: card.id, playerColor: card.playerColor })
  }, [card, setupExercise])

  // The move is found: the answer goes to the API, once per card (the attempt id is the guard).
  const saved = useRef<string>('')
  useEffect(
    () =>
      useGameStore.subscribe((next, prev) => {
        if (!card || next.status !== 'completed' || prev.status === 'completed' || next.exerciseId !== card.id) return
        if (saved.current === attemptId.current) return
        saved.current = attemptId.current
        const { mistakes, pieceHints, revealedMoves } = next
        setPhase('saving')
        const attempt = attemptId.current
        const send = () => answerMistakeAction(card.id, { mistakes, pieceHints, revealedMoves }, attempt)
        const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
        // A quick find waits out the API's minimum time instead of being refused; one more try
        // (same attempt id, so never paid twice) covers a clock a little off.
        wait(answerDelayMs(shownAt.current, Date.now()))
          .then(send)
          .catch(() => wait(1000).then(send))
          .then((answer) => {
            if (!answer) throw new Error('no session')
            setOutcome(answer)
            setPhase('done')
          })
          .catch(() => setPhase('unsaved'))
      }),
    [card],
  )

  const goNext = useCallback(async () => {
    setNoAnswer(false)
    const next = await nextMistakeAction().catch(() => null)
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
    nextButton.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || isTypingTarget(event.target as HTMLElement | null)) return
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return
      event.preventDefault()
      void goNext()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [finished, goNext])

  if (!card) {
    return (
      <div className="mx-auto max-w-[60ch] py-10 text-center">
        <p className="font-display text-[22px] text-ink-900">{m.noneLeft}</p>
        <Link href="/treino/erros" className={buttonClasses({ size: 'lg', className: 'mt-6' })}>
          {m.backTo}
        </Link>
      </div>
    )
  }

  return (
    <PuzzleStage credit={false}>
      <p className="text-[17px] font-semibold text-ink-600">
        {m.source}
        <span className="font-normal text-ink-500"> · {format(m.moveOf, { number: card.moveNumber, platform: PLATFORM_LABEL[card.platform] })}</span>
      </p>
      <p className="mt-1 font-display font-semibold text-[28px] @4xl:text-[34px] leading-tight text-ink-900">{t.chess.sparring.review.kinds[card.kind]}</p>

      <Status phase={phase} outcome={outcome} card={card} />

      {finished ? (
        <div className="mt-6 flex flex-col gap-3">
          <button ref={nextButton} type="button" onClick={() => void goNext()} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
            {noAnswer ? t.errors.route.retry : m.next}
          </button>
          {noAnswer && <p role="alert" className="text-[17px] text-margin-ink">{t.errors.noAnswer}</p>}
          <p className="text-[17px] text-ink-500">
            {m.nextKey}
            {dueLeft > 0 && <> · {plural(locale, dueLeft, m.dueLeft)}</>}
            {card.gameUrl && (
              <>
                {' · '}
                <a href={card.gameUrl} target="_blank" rel="noreferrer" className="link-pen">
                  {m.game}
                </a>
              </>
            )}
          </p>
        </div>
      ) : (
        <HintButton disabled={phase !== 'playing'} />
      )}

      {phase === 'playing' && <KeyboardMove />}
    </PuzzleStage>
  )
}

function Status({ phase, outcome, card }: { phase: Phase; outcome: GameMistakeAttemptOutcome | null; card: GameMistakeCard }) {
  const { t, locale } = useI18n()
  const m = t.mistakes.trainer
  const review = t.chess.sparring.review
  const status = useGameStore((s) => s.status)
  const mistakes = useGameStore((s) => s.mistakes)
  const pieceHints = useGameStore((s) => s.pieceHints)
  const revealedMoves = useGameStore((s) => s.revealedMoves)
  const hintLevel = useGameStore((s) => s.hintLevel)

  const best = sanToLanguage(card.bestSan, locale)
  // The sparring review's sentence for "a better move" points at an arrow this board does not draw.
  const detail = card.kind === 'inaccuracy' ? m.otherDetail : review.details[card.kind]
  const explanation = format(detail, { best, piece: card.piece ? review.pieces[card.piece] : '' })

  let lines: { text: string; tone?: 'good' | 'bad' | 'tip' }[]
  if (phase === 'done' && outcome) {
    lines = [{ text: m.result[outcome.result], tone: outcome.result === 'failed' ? 'bad' : 'good' }, { text: explanation }]
    lines.push({ text: plural(locale, outcome.intervalDays, m.comesBack) })
    lines.push({ text: `${m.tip}: ${t.mistakes.tips[card.kind]}`, tone: 'tip' })
  } else if (phase === 'unsaved') {
    lines = [{ text: m.result[puzzleResult({ mistakes, pieceHints, revealedMoves })] }, { text: explanation }, { text: m.saveFailed }]
  } else if (phase === 'saving') {
    lines = [{ text: m.result[puzzleResult({ mistakes, pieceHints, revealedMoves })], tone: mistakes > 0 ? 'bad' : 'good' }, { text: m.saving }]
  } else if (hintLevel === 2) {
    // The arrow alone would leave out whoever does not see the board.
    lines = [{ text: format(m.revealed, { best }) }]
  } else if (status === 'error') {
    lines = [{ text: m.wrong, tone: 'bad' }]
  } else {
    lines = [{ text: format(m.intro, { played: sanToLanguage(card.playedSan, locale) }) }, { text: m.playAs[card.playerColor] }]
  }

  return (
    <div aria-live="polite" className="mt-4 min-h-[4.5rem]">
      {lines.map((line, i) => (
        <p
          key={`${i}-${line.text}`}
          className={cn(
            i === 0 ? 'font-display text-[22px] @4xl:text-[24px] leading-snug' : 'mt-2 text-[17px] leading-relaxed',
            line.tone === 'good' && 'text-accent',
            line.tone === 'bad' && 'text-margin-ink',
            line.tone === 'tip' && 'border-l-2 border-accent pl-3 text-ink-800',
            !line.tone && 'text-ink-900',
          )}
        >
          {line.text}
        </p>
      ))}
    </div>
  )
}
