'use client'

import { useEffect, useMemo, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { askHelp, challengeHelp, missChallenge, solveChallenge, type PlayChallenge } from '@chess-openings/domain'
import { adviseMove } from '@chess-openings/domain/play/arrow'
import type { Move } from 'chess.js'
import { ChessBoard } from '@/components/chess/board/ChessBoard'
import { LessonSheet } from '@/components/chess/LessonSheet'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { Drawing } from '@/lib/board/drawing'
import type { Moves } from '@/lib/board/hand'
import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { gameAfterMove, gameAfterReply, leavesNoMove, rivalReply, type GameState } from '@/lib/challenge-game'
import { impossibleReason, moveByHand, shutSquares, type ShutSquare } from '@/lib/challenge-proof'
import { markDrawings } from '@/lib/challenge-run'
import { tellImpossible, tellShut } from '@/lib/challenge-words'
import { moveSoundKind } from '@/lib/move-sound'
import { sounds } from '@/lib/sound'
import { ChallengeFrame, boardSide } from './ChallengeFrame'
import { spokenOf, type ChallengePageProps } from './ChallengePage'
import { ChallengeText, type Spoken } from './ChallengeText'
import { shutMarks } from './shut-marks'

interface Standing {
  fen: string
  lastMove: [Square, Square] | null
  // The student's moves so far.
  moves: number
}

interface Reply extends Spoken {
  drawings?: Drawing[]
  shut?: ShutSquare[]
}

const NO_MOVES: Moves = new Map()
// Time to see one's own move before the answer.
const REPLY_MS = 450

// A position played out to a goal, against a rival that needs no engine. A mistake is explained
// and taken back; who still cannot find the way gets the arrow, move by move.
export function PlayPage({ challenge, run, again, takeFocus, place, notice, away, onRun, onNext }: ChallengePageProps<PlayChallenge>) {
  const { t, locale } = useI18n()
  const c = t.challenge
  const student = challenge.fen.split(' ')[1] as 'w' | 'b'
  const start: Standing = { fen: challenge.fen, lastMove: null, moves: 0 }
  const [game, setGame] = useState(start)
  const [state, setState] = useState<GameState>('on')
  const [reply, setReply] = useState<Reply | null>(null)
  // Where the student was before each move, to take one back; and what each move left.
  const [past, setPast] = useState<{ before: Standing; after: string }[]>([])
  // The first time, the move that draws is stopped before it happens.
  const [warned, setWarned] = useState(false)
  // In a guided game the arrow is the lesson: it was not asked for, and the game still ends clean.
  const guided = challenge.guided ?? false
  const help = guided ? 'answer' : challengeHelp(run)
  // Who follows the arrow is not also counted against.
  const limit = help === 'answer' ? Infinity : challenge.limit
  const { goal, rival } = challenge
  const myTurn = state === 'on' && game.fen.split(' ')[1] === student

  function end(next: GameState, move?: Move) {
    setState(next)
    if (next === 'on') return
    if (next !== 'won') {
      onRun((now) => missChallenge(now))
      sounds.wrong()
      const said = format(c.play[next], { piece: move?.captured ? c.piece[move.captured] : '', limit: challenge.limit })
      if (next === 'stalemate' && move) return setReply({ said, where: tellShut(c, locale, move.after).where, shut: shutSquares(move.after) })
      return setReply({ said, ...(next === 'taken' && move && { where: format(c.where, { square: move.to }), drawings: [{ from: move.to, ink: 'red' }] }) })
    }
    onRun(solveChallenge)
    if (!move?.san.endsWith('#')) {
      sounds.correct(1)
      return setReply({ said: [goal === 'promote' ? c.play.promoted : c.play.cleared, challenge.after].filter(Boolean).join(' ') })
    }
    sounds.mate()
    const { said: proof, where } = tellShut(c, locale, move.after)
    setReply({ title: c.right.checkmate, said: challenge.after ?? proof, proof: challenge.after ? proof : undefined, where, shut: shutSquares(move.after) })
  }

  function play(from: Square, to: Square) {
    const move = moveByHand(game.fen, from, to)
    if (!move) return
    if (!warned && leavesNoMove(move, goal, rival)) {
      setWarned(true)
      sounds.wrong()
      return setReply({ said: c.play.warning })
    }
    sounds.move(moveSoundKind(move))
    const moves = game.moves + 1
    setReply(null)
    setPast([...past, { before: game, after: move.after }])
    setGame({ fen: move.after, lastMove: [from, to], moves })
    end(gameAfterMove({ goal, rival, limit }, move, moves), move)
  }

  useEffect(() => {
    if (state !== 'on' || myTurn || away) return
    const answer = rivalReply(game.fen, rival, Math.random)
    const timer = window.setTimeout(
      () => {
        const { fen, move } = answer
        if (move) sounds.move(moveSoundKind(move))
        setGame({ ...game, fen, lastMove: move ? [move.from, move.to] : game.lastMove })
        end(gameAfterReply({ goal }, answer, student), move ?? undefined)
      },
      answer.move ? REPLY_MS : 0,
    )
    return () => window.clearTimeout(timer)
    // One answer per position: `end` only reads what does not change while the rival thinks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.fen, state, away])

  function takeBack() {
    const last = past.at(-1)
    const restart = state === 'limit' || !last
    setGame(restart ? start : last.before)
    setPast(restart ? [] : past.slice(0, -1))
    setReply(null)
    setState('on')
  }

  const moves = useMemo<Moves>(() => (myTurn ? (ChessWrapper.getLegalMovesMap(game.fen) as unknown as Moves) : NO_MOVES), [myTurn, game.fen])
  const advice = useMemo(() => (help === 'none' || !myTurn ? null : adviseMove({ goal, rival }, game.fen, past.map(({ after }) => after))), [help, myTurn, goal, rival, game.fen, past])
  const hint: Drawing[] = [
    ...(game.moves === 0 && !again ? markDrawings(challenge.marks) : []),
    ...(advice ? [{ from: advice.from as Square, ...(help === 'answer' && { to: advice.to as Square }), ink: 'yellow' as const }] : []),
  ]
  // One mark at a time. The arrow stays: who follows it must not lose it for a slip of the hand.
  const drawings = !advice && reply?.drawings?.length ? reply.drawings : hint
  const lost = state !== 'on' && state !== 'won'
  // Nobody is left in front of a game with no way on.
  const mayLeave = help === 'answer' && myTurn && !advice

  return (
    <ChallengeFrame
      notice={notice}
      board={
        <ChessBoard
          fen={game.fen}
          side={boardSide(challenge)}
          moves={moves}
          onMove={play}
          onRefused={(from, to) => {
            const reason = impossibleReason(game.fen, from, to)
            if (reason) setReply(tellImpossible(c, reason))
          }}
          lastMove={game.lastMove}
          check={ChessWrapper.isCheck(game.fen)}
          marks={shutMarks(reply?.shut)}
          drawings={drawings}
        />
      }
    >
      <LessonSheet
        place={place}
        page={String(run.at)}
        foot={
          lost ? (
            <button type="button" className="ls-button" data-go data-onward onClick={takeBack}>
              {state === 'limit' ? c.play.restart : c.play.back}
            </button>
          ) : state === 'won' || mayLeave ? (
            <button
              type="button"
              className="ls-button"
              data-go
              data-onward
              onClick={() => {
                onRun(solveChallenge)
                onNext({ fen: game.fen, lastMove: game.lastMove, ...spokenOf(reply) })
              }}
            >
              {c.next}
            </button>
          ) : (
            help !== 'answer' && (
              <button type="button" className="ls-button" data-hint onClick={() => onRun(askHelp)}>
                <Lightbulb aria-hidden />
                {c.help[help]}
              </button>
            )
          )
        }
      >
        <ChallengeText run={run} ask={challenge.ask} again={again && state !== 'won'} takeFocus={takeFocus} reply={reply}>
          {state === 'on' && <p className="ls-aside">{help === 'answer' ? (advice && !guided ? c.help.answer : '') : format(c.play.count, { n: Math.min(game.moves + 1, challenge.limit), limit: challenge.limit })}</p>}
        </ChallengeText>
      </LessonSheet>
    </ChallengeFrame>
  )
}
