'use client'

import { useState, type ReactNode } from 'react'
import { useIdle } from '@/hooks/useIdle'
import { useNarration } from '@/hooks/useNarration'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { coachLine } from '@/lib/coach-message'
import { firstChild } from '@/lib/lesson-steps'
import { WANT_HINT_MS } from '@/lib/timing'
import { hintedPiece } from '@/lib/typed-move'
import { isRefuted, useGameStore } from '@/store/GameStore'
import { GlossaryText } from './GlossaryText'
import { TypedMove } from './TypedMove'
import { useMoveLabel } from '@/hooks/useMoveLabel'

// An answer longer than this is set one size smaller.
const LONG = 130

interface Answer {
  text: string
  shown?: ReactNode
  // It waits for the other side's reply to land.
  late?: boolean
  // The try is over: the sentence stays for whoever is still thinking about it.
  past?: boolean
}

// What a page answers while the student looks for a move without the arrow, in a question and from
// memory alike: the hint asked for, what the last try was worth, and the row of actions.
export function useAnswering() {
  const { fen, status, step, comment, hintLevel, tried, refutation, exerciseMoves, currentNodeId, playerColor, requestHint, playNextMove, tryAgain } = useGameStore()
  const { t } = useI18n()
  const a = t.play.ask
  const label = useMoveLabel()
  const why = useNarration(coachLine.text(refutation?.why ?? ''))
  const refuted = useGameStore(isRefuted)
  const next = firstChild(exerciseMoves, currentNodeId)
  const turn = !!next && !next.isOpponentResponse && (status === 'idle' || status === 'error') && !refuted

  const [pen, setPen] = useState<{ at: string | null; first: string } | null>(null)
  const writing = turn && pen?.at === currentNodeId ? pen : null
  // What is on screen while the student thinks: a new try, a hint or a new move starts it over.
  const here = `${step}:${currentNodeId}:${tried.length}:${hintLevel}`
  const [nudged, setNudged] = useState<string | null>(null)
  const wantsHint = useIdle(turn && hintLevel === 0 ? here : null, WANT_HINT_MS)

  const named = (san: string) => {
    const played = ChessWrapper.playMove(fen, san)
    return played ? label({ san, fen: played.newFen }) : san
  }
  const refusal = (): Answer | null => {
    if (!refutation) {
      if (tried.length === 0) return null
      const off = format(a.off, { move: named(tried[tried.length - 1]) })
      return { text: hintLevel === 0 ? `${off} ${a.offNext}` : off }
    }
    const move = label(refutation)
    const reply = refutation.reply && format(playerColor === 'white' ? a.reply.black : a.reply.white, { move: label(refutation.reply) })
    const mild = refutation.mild && !why.text && a.mild
    return {
      text: [`${move}.`, reply, why.text || mild].filter(Boolean).join(' '),
      late: refuted && reply !== null,
      past: !refuted,
      shown: (
        <>
          <s>{move}</s> {reply}
          {why.text && (
            // On a small phone the reply alone stays, when there is one.
            <span className={reply ? 'ls-why' : undefined}>
              {' '}
              <GlossaryText text={why.text} language={why.language} />
            </span>
          )}
          {mild && <span className="ls-why"> {mild}</span>}
        </>
      ),
    }
  }

  const answers: Answer[] = []
  const piece = turn ? hintedPiece(fen, next.san) : null
  if (refuted || piece) {
    const also = comment.kind === 'move' && comment.key === 'alsoServes' ? comment : null
    if (also && piece && hintLevel === 2) answers.push({ text: format(a.alsoFollow, { move: named(also.san), book: label(next!) }) })
    else {
      if (piece && hintLevel === 1) answers.push({ text: format(a.piece, { piece: t.play.pieces[piece.piece], square: piece.square }) })
      if (piece && hintLevel === 2) answers.push({ text: format(a.move, { move: label(next!) }) })
      const last = also && piece ? { text: format(a.also, { move: named(also.san), piece: t.play.pieces[piece.piece] }) } : nudged === here ? { text: a.nudge } : refusal()
      if (last) answers.push(last)
    }
  }

  return {
    turn,
    answers,
    writing: writing !== null,
    onType: turn ? (first: string) => setPen({ at: currentNodeId, first }) : undefined,
    onNothing: turn && hintLevel < 2 ? () => setNudged(here) : undefined,
    pen: writing && <TypedMove key={currentNodeId} first={writing.first} onClose={() => setPen(null)} />,
    foot: (
      <>
        {/* One button whose words change, so whoever uses the keyboard never loses it. */}
        <button
          key="main"
          type="button"
          className="ls-button"
          data-go={refuted || undefined}
          data-hint={(!refuted && hintLevel < 2) || undefined}
          data-onward={refuted || hintLevel === 2 || undefined}
          data-call={wantsHint || undefined}
          onClick={refuted ? tryAgain : hintLevel === 2 ? playNextMove : requestHint}
        >
          {refuted ? a.again : hintLevel === 2 ? t.play.along.forMe : hintLevel === 1 ? a.show : wantsHint ? a.wantHint : a.hint}
        </button>
        {turn && <WriteButton key="typed" onClick={() => setPen({ at: currentNodeId, first: '' })} />}
      </>
    ),
  }
}

export function WriteButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="ls-button" data-typed onClick={onClick}>
      {useI18n().t.play.typed.label}
    </button>
  )
}

export function Answers({ answers }: { answers: Answer[] }) {
  return (
    <div className="ls-answer">
      {answers.map(({ text, shown, late, past }, index) => (
        <p key={text} className={cn(index === 0 ? 'ls-voice' : 'ls-aside', 'ls-enter', late && 'ls-late')} data-past={(past && index === 0) || undefined} data-long={text.length > LONG || undefined}>
          {shown ?? text}
        </p>
      ))}
    </div>
  )
}
