'use client'

import { useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Lightbulb } from 'lucide-react'
import {
  askHelp,
  challengeHelp,
  gradeSafetyAnswer,
  isRightMove,
  missChallenge,
  solveChallenge,
  type Challenge,
  type ChallengeRun,
  type MoveChallenge,
  type SquaresChallenge,
  type Verdict,
  type VerdictChallenge,
} from '@chess-openings/domain'
import { ChessBoard } from '@/components/chess/board/ChessBoard'
import { LessonSheet, type LessonPlace } from '@/components/chess/LessonSheet'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import type { Drawing } from '@/lib/board/drawing'
import type { Moves } from '@/lib/board/hand'
import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { answerMove, impossibleReason, moveByHand, positionStatus, shutSquares, squareReason, verdictReason, wayOut, wrongReason, type ShutSquare } from '@/lib/challenge-proof'
import { markDrawings } from '@/lib/challenge-run'
import { drawReason, sayImpossible, sayRightMove, sayShut, sayStatus, sayWrong } from '@/lib/challenge-words'
import { moveSoundKind } from '@/lib/move-sound'
import { sounds } from '@/lib/sound'
import { ChallengeFrame, boardSide } from './ChallengeFrame'
import { ChallengeText, type Spoken } from './ChallengeText'

interface Reply extends Spoken {
  // A right answer, or a wrong move left on the board to be looked at; otherwise the student goes on trying.
  stop: 'right' | 'wrong' | null
  fen?: string
  lastMove?: [Square, Square]
  drawings?: Drawing[]
  shut?: ShutSquare[]
}

export interface ChallengePageProps<C extends Challenge = Challenge> {
  challenge: C
  run: ChallengeRun
  // The second time this challenge is asked: without the author's marks.
  again: boolean
  takeFocus: boolean
  place: LessonPlace
  notice?: boolean
  onRun: (change: (run: ChallengeRun) => ChallengeRun) => void
  onNext: (board: { fen: string; lastMove: [string, string] | null }) => void
}

const NO_MOVES: Moves = new Map()
// Long enough to see the position before the move that is asked about.
const POSE_MS = 500

// One challenge: one request, the board, and an answer to everything the student tries.
export function ChallengePage(props: ChallengePageProps) {
  const { challenge, run, again, takeFocus, place, notice, onRun, onNext } = props
  const { t, locale } = useI18n()
  const c = t.challenge
  const [reply, setReply] = useState<Reply | null>(null)
  const [chosen, setChosen] = useState<readonly Square[]>([])
  const [ruledOut, setRuledOut] = useState<readonly Verdict[]>([])
  const [posed, asked] = usePosed(challenge)
  const help = challengeHelp(run)
  const fen = reply?.fen ?? posed.fen
  const lastMove = reply?.lastMove ?? (reply?.fen ? null : posed.lastMove)
  const stop = reply?.stop ?? null

  const moves = useMemo<Moves>(() => (challenge.kind === 'move' && !stop ? (ChessWrapper.getLegalMovesMap(challenge.fen) as unknown as Moves) : NO_MOVES), [challenge, stop])

  const right = (next: Omit<Reply, 'stop'>) => {
    onRun(solveChallenge)
    setReply({ ...next, stop: 'right' })
    if (next.title) sounds.mate()
    else sounds.correct(1)
  }
  const withAfter = (said: string) => (challenge.after ? `${said} ${challenge.after}` : said)
  const wrong = (next: Reply, impossible = false) => {
    onRun((now) => missChallenge(now, { impossible }))
    setReply(next)
    if (!impossible) sounds.wrong()
  }

  function play(ask: MoveChallenge, from: Square, to: Square) {
    const move = moveByHand(ask.fen, from, to, ask.accept)
    if (!move) return
    sounds.move(moveSoundKind(move))
    const board = { fen: move.after, lastMove: [from, to] as [Square, Square] }
    if (isRightMove(ask, move.san)) {
      if (!move.san.endsWith('#')) return right({ ...board, said: withAfter(sayRightMove(c, ask, move)) })
      const proof = sayShut(c, locale, move.after)
      return right({ ...board, title: c.right.checkmate, said: challenge.after ?? proof, proof: challenge.after ? proof : undefined, shut: shutSquares(move.after) })
    }
    const reason = wrongReason(ask.rule, move)
    wrong({ ...board, said: ask.misses[move.san] ?? sayWrong(c, reason), drawings: drawReason(reason), stop: 'wrong' })
  }

  function refuse(from: Square, to: Square) {
    const reason = impossibleReason(challenge.fen, from, to)
    if (reason) wrong({ said: sayImpossible(c, reason), stop: null, drawings: reason.kind === 'in-the-way' ? [{ from: reason.at, ink: 'red' }] : [] }, true)
  }

  function judge(ask: VerdictChallenge, said: Verdict) {
    const status = positionStatus(asked)
    if (said === status) {
      const out = wayOut(asked)
      return right({ said: withAfter(sayStatus(c, locale, status, asked)), shut: out ? undefined : shutSquares(asked), drawings: out ? drawReason(out, 'green') : [] })
    }
    const reason = verdictReason(asked, said)
    setRuledOut((now) => [...now, said])
    wrong({ said: sayWrong(c, reason), drawings: drawReason(reason), stop: null })
  }

  function grade(ask: SquaresChallenge) {
    const { missed, extra } = gradeSafetyAnswer(ask.squares, chosen)
    if (missed.length + extra.length === 0) return right({ said: withAfter(c.right.other) })
    setChosen(chosen.filter((square) => !extra.includes(square)))
    const reason = extra.length > 0 ? squareReason(ask.fen, ask.rule, extra[0] as Square) : null
    wrong({ said: reason ? sayWrong(c, reason) : plural(locale, missed.length, c.missing), drawings: reason ? drawReason(reason) : [], stop: null })
  }

  const toggle = (square: Square) => {
    setReply(null)
    setChosen((now) => (now.includes(square) ? now.filter((s) => s !== square) : [...now, square]))
  }
  const tap = (event: MouseEvent | KeyboardEvent) => {
    if ('key' in event && event.key !== 'Enter' && event.key !== ' ') return
    const square = (event.target as HTMLElement).dataset.square as Square | undefined
    if (stop === 'wrong') setReply(null)
    else if (stop || challenge.kind !== 'squares' || !square) return
    else toggle(square)
    event.preventDefault()
  }

  const drawings = [
    ...(again || stop ? [] : markDrawings(challenge.marks)),
    ...(stop ? [] : helpDrawings(challenge, help, chosen)),
    ...(reply?.drawings ?? []),
  ]
  const marks = new Map<Square, string>(challenge.kind === 'squares' ? (stop ? challenge.squares.map((s) => [s as Square, 'right']) : chosen.map((s) => [s, 'chosen'])) : [])
  reply?.shut?.forEach(({ square, by }, i) => marks.set(square, `${by === 'own' ? 'own' : 'shut'} n${i}`))

  const helped = stop || help === 'none' ? null : challenge.kind === 'squares' ? c.help.squares : challenge.kind === 'move' ? (help === 'piece' ? c.help.shown : c.help.answer) : null
  return (
    <ChallengeFrame
      notice={notice}
      board={
        <div className="h-full w-full" onClick={tap} onKeyDown={tap}>
          <ChessBoard
            fen={fen}
            side={boardSide(challenge)}
            moves={moves}
            onMove={challenge.kind === 'move' ? (from, to) => play(challenge, from, to) : undefined}
            onRefused={refuse}
            lastMove={lastMove}
            check={ChessWrapper.isCheck(fen)}
            marks={marks}
            drawings={drawings}
          />
        </div>
      }
    >
      <LessonSheet
        place={place}
        page={String(run.at)}
        foot={
          stop ? (
            <button type="button" className="ls-button" data-go data-onward onClick={() => (stop === 'right' ? onNext({ fen, lastMove: lastMove ? [lastMove[0], lastMove[1]] : null }) : setReply(null))}>
              {stop === 'right' ? c.next : c.tryAgain}
            </button>
          ) : challenge.kind === 'verdict' ? (
            challenge.choices.map((choice) => (
              <button key={choice} type="button" className="ls-button ch-choice" disabled={ruledOut.includes(choice)} onClick={() => judge(challenge, choice)}>
                {c.verdicts[choice]}
              </button>
            ))
          ) : challenge.kind === 'play' ? (
            // Playing the position out has no board of its own yet: the page is read and turned.
            <button type="button" className="ls-button" data-go data-onward onClick={() => (onRun(solveChallenge), onNext({ fen, lastMove: null }))}>
              {c.next}
            </button>
          ) : (
            <>
              {help !== 'answer' && (
                <button type="button" className="ls-button" data-hint onClick={() => onRun(askHelp)}>
                  <Lightbulb aria-hidden />
                  {c.help[help]}
                </button>
              )}
              {challenge.kind === 'squares' && (
                <button type="button" className="ls-button" data-go data-onward disabled={chosen.length === 0} onClick={() => grade(challenge)}>
                  {c.check}
                </button>
              )}
            </>
          )
        }
      >
        <ChallengeText run={run} ask={challenge.ask} again={again && !stop} takeFocus={takeFocus} reply={reply}>
          {helped && <p className="ls-aside">{helped}</p>}
          {!stop && challenge.kind === 'squares' && <span className="sr-only">{chosen.map((square) => format(c.chosen, { square })).join(', ')}</span>}
        </ChallengeText>
      </LessonSheet>
    </ChallengeFrame>
  )
}

// "Is it mate?" is asked about a move: the board shows it being played. The second value is the
// position the question is about, whatever the board shows by now.
function usePosed(challenge: Challenge): [{ fen: string; lastMove: [Square, Square] | null }, string] {
  const san = challenge.kind === 'verdict' ? challenge.move : null
  const move = useMemo(() => (san ? (ChessWrapper.playMove(challenge.fen, san)?.moveDetails ?? null) : null), [challenge.fen, san])
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!move) return
    const timer = window.setTimeout(() => {
      setShown(true)
      sounds.move(moveSoundKind(move))
    }, POSE_MS)
    return () => window.clearTimeout(timer)
  }, [move])
  const posed = move && shown ? { fen: move.after, lastMove: [move.from, move.to] as [Square, Square] } : { fen: challenge.fen, lastMove: null }
  return [posed, move?.after ?? challenge.fen]
}

// What the board gives away: first which piece, or one of the squares; then the whole answer.
function helpDrawings(challenge: Challenge, help: ReturnType<typeof challengeHelp>, chosen: readonly string[]): Drawing[] {
  if (help === 'none') return []
  if (challenge.kind === 'move') {
    const move = answerMove(challenge)
    return move ? [{ from: move.from, ...(help === 'answer' && { to: move.to }), ink: 'yellow' }] : []
  }
  if (challenge.kind !== 'squares') return []
  const missing = challenge.squares.filter((square) => !chosen.includes(square))
  return (help === 'answer' ? missing : missing.slice(0, 1)).map((square) => ({ from: square as Square, ink: 'yellow' }))
}
