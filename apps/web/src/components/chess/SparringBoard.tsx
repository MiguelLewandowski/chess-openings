'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import { Chess } from 'chess.js'
import { ArrowLeft, Flag, Lightbulb, RefreshCcw, Undo2 } from 'lucide-react'
import type { SparringCourse, SparringReward } from '@chess-openings/domain'
import { Button, Card } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { gameReport, moveRows, redoFrom, sideToMove, sparringOutcome, type Ply, type SparringColor, type SparringOutcome, type SparringReport, type PlayBackLink } from '@/lib/sparring'
import { botLevel, chooseBotMove, type BotLevelKey } from '@/lib/sparring-bot'
import { uciToSan } from '@/lib/sparring-review'
import { parseTypedMove } from '@/lib/typed-move'
import { StockfishEngine } from '@/lib/stockfish'
import { useEngineEvaluation } from '@/hooks/useEngineEvaluation'
import { recordSparringGameAction, type SparringActionResult } from '@/app/actions/sparring.actions'
import EvalBar from './EvalBar'
import { NotationToggle } from './NotationToggle'
import { SparringLevelPicker, SparringStartPicker } from './SparringSetup'
import SparringReview, { type ReviewFocus } from './SparringReview'
import { useNotationStyle } from '@/lib/notation-preference'
import { sanToLanguage, sanToWords } from '@/lib/notation-words'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { SparringRewardNote } from './SparringRewardNote'

type Phase = 'player' | 'engine' | 'over'

// Deeper than in the lessons: here the bar is the live read of a real game.
const SPARRING_EVAL_DEPTH = 16
// The hint asks the engine at full strength, a little deeper than the bot looks.
const HINT_DEPTH = 12
// A reply under this long feels like a machine slamming the move down.
const MIN_REPLY_MS = 600

type Hint = { stage: 'thinking' } | { stage: 'piece' | 'move'; move: string }

const newGameId = () => crypto.randomUUID()

// Free play against the in-browser Stockfish, from the start or from the end of a lesson. It
// keeps its own state instead of the GameStore: there is no line to follow. The bot's move comes
// from the engine's best candidates and the chosen level's error profile (see sparring-bot);
// a finished game is sent to the API, which pays XP for playing, never for winning.
export default function SparringBoard({
  startFen,
  player,
  initialLevel,
  back,
  courses,
  lessonTitle,
}: {
  startFen: string
  player: SparringColor
  initialLevel: BotLevelKey
  // The page's way out: the lesson it came from, or the openings.
  back: PlayBackLink
  // Where a new game can start (the ends of the lessons the student finished).
  courses: SparringCourse[]
  lessonTitle: string | null
}) {
  const [plies, setPlies] = useState<Ply[]>([{ fen: startFen, san: null, uci: null, lastMove: null }])
  const [levelKey, setLevelKey] = useState<BotLevelKey>(initialLevel)
  const [resigned, setResigned] = useState(false)
  const [confirmResign, setConfirmResign] = useState(false)
  const [hint, setHint] = useState<Hint | null>(null)
  const [gameId, setGameId] = useState(newGameId)
  const [reward, setReward] = useState<SparringReward | 'failed' | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [focus, setFocus] = useState<ReviewFocus | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const boardRef = useRef<HTMLDivElement>(null)
  const cgRef = useRef<Api | null>(null)
  const engineRef = useRef<StockfishEngine | null>(null)
  const recordedRef = useRef<string | null>(null)
  // The last game sent, to send it again when its review finds the API never got it.
  const reportRef = useRef<SparringReport | null>(null)
  const { t, locale } = useI18n()
  const m = t.chess.sparring
  const level = botLevel(levelKey)

  const fen = plies[plies.length - 1].fen
  const boardOutcome = sparringOutcome(plies.map((p) => p.fen), player)
  const outcome: SparringOutcome | null = boardOutcome ?? (resigned ? { result: 'loss', reason: 'resigned' } : null)
  const phase: Phase = outcome ? 'over' : sideToMove(fen) === player ? 'player' : 'engine'
  // A second engine, at full strength, for the bar: the opponent's only lists candidates.
  const evaluation = useEngineEvaluation(focus ? plies[focus.index].fen : fen, { enabled: true, depth: SPARRING_EVAL_DEPTH })

  const play = useCallback((uci: string) => {
    setPlies((prev) => {
      const last = prev[prev.length - 1]
      const result = ChessWrapper.playMove(last.fen, { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
      if (!result) return prev
      const move = result.moveDetails
      return [...prev, { fen: result.newFen, san: move.san, uci: move.from + move.to + (move.promotion ?? ''), lastMove: [move.from, move.to] }]
    })
    setHint(null)
  }, [])

  useEffect(() => {
    const engine = new StockfishEngine()
    engineRef.current = engine
    return () => engine.terminate()
  }, [])

  useEffect(() => {
    if (!boardRef.current || cgRef.current) return
    cgRef.current = Chessground(boardRef.current, {
      fen: startFen,
      orientation: player,
      premovable: { enabled: false },
      movable: { color: player, free: false, dests: new Map() },
      // Chessground only offers legal destinations; promotion is always to a queen, like in
      // the lessons.
      events: { move: (orig, dest) => play(`${orig}${dest}`) },
    })
    return () => {
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [startFen, player, play])

  // The board shows the live game, or, during the review, the position of the moment looked at
  // with the move played (red) and the better one (green).
  useEffect(() => {
    const shown = focus ? plies[focus.index] : plies[plies.length - 1]
    const shapes: DrawShape[] = []
    if (focus) {
      shapes.push({ orig: focus.played.slice(0, 2) as Key, dest: focus.played.slice(2, 4) as Key, brush: 'red' })
      shapes.push({ orig: focus.best.slice(0, 2) as Key, dest: focus.best.slice(2, 4) as Key, brush: 'green' })
    } else if (hint && hint.stage !== 'thinking') {
      const from = hint.move.slice(0, 2) as Key
      shapes.push(hint.stage === 'piece' ? { orig: from, brush: 'green' } : { orig: from, dest: hint.move.slice(2, 4) as Key, brush: 'green' })
    }
    cgRef.current?.set({
      fen: shown.fen,
      turnColor: sideToMove(shown.fen),
      lastMove: (shown.lastMove as [Key, Key] | null) ?? undefined,
      check: new Chess(shown.fen).inCheck(),
      movable: { color: player, free: false, dests: !focus && phase === 'player' ? ChessWrapper.getLegalMovesMap(shown.fen) : new Map() },
    })
    cgRef.current?.setAutoShapes(shapes)
  }, [plies, phase, player, focus, hint])

  // The bot's move: the engine lists its candidates, the level picks one.
  useEffect(() => {
    if (phase !== 'engine' || !engineRef.current) return
    let current = true
    const started = Date.now()
    engineRef.current.candidates(fen, { depth: level.depth, multiPv: level.multiPv }).then(async (candidates) => {
      if (!current || !candidates) return
      const legalMoves = new Chess(fen).moves({ verbose: true }).map((mv) => mv.from + mv.to + (mv.promotion ?? ''))
      const move = chooseBotMove({ candidates, legalMoves, level, random: Math.random })
      if (!move) return
      const wait = MIN_REPLY_MS - (Date.now() - started)
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
      if (!current) return
      const san = uciToSan(fen, move)
      play(move)
      if (san) setAnnouncement(format(m.opponentMoved, { name: level.name, move: sanToWords(sanToLanguage(san, locale), locale) }))
    })
    return () => {
      current = false
      engineRef.current?.cancel()
    }
  }, [phase, fen, level, play, locale, m.opponentMoved])

  // A finished game goes to the API once (per game id).
  const endReason = outcome?.reason ?? null
  useEffect(() => {
    if (!endReason || recordedRef.current === gameId) return
    recordedRef.current = gameId
    const report = gameReport({ gameId, plies, player, resigned: endReason === 'resigned', level: levelKey })
    reportRef.current = report
    recordSparringGameAction(report).then((result) => setReward(result.status === 'ok' ? result.reward : result.status === 'signed-out' ? null : 'failed'))
  }, [endReason, gameId, plies, player, levelKey])

  const resendGame = useCallback(async (): Promise<SparringActionResult> => {
    const report = reportRef.current
    if (!report) return { status: 'error' }
    const result = await recordSparringGameAction(report)
    if (result.status === 'ok') setReward(result.reward)
    return result
  }, [])

  const getEngine = useCallback(() => engineRef.current, [])

  const askHint = async () => {
    if (phase !== 'player' || !engineRef.current) return
    if (hint && hint.stage === 'piece') {
      setHint({ stage: 'move', move: hint.move })
      const san = uciToSan(fen, hint.move)
      if (san) setAnnouncement(format(m.hintBest, { move: sanToWords(sanToLanguage(san, locale), locale) }))
      return
    }
    setHint({ stage: 'thinking' })
    const analysis = await engineRef.current.analyzeWithMove(fen, { depth: HINT_DEPTH })
    if (!analysis?.bestMove) {
      setHint(null)
      return
    }
    setHint({ stage: 'piece', move: analysis.bestMove })
    setAnnouncement(m.hintPiece)
  }

  // Back to the student's previous turn: drops the engine's reply (if it came) and the
  // student's own move. Never past the starting position.
  const undo = () => {
    setHint(null)
    setPlies((prev) => {
      let next = prev.slice(0, Math.max(1, prev.length - 1))
      while (next.length > 1 && sideToMove(next[next.length - 1].fen) !== player) next = next.slice(0, -1)
      return next
    })
  }

  const startNewGame = (from: Ply[]) => {
    setPlies(from)
    setResigned(false)
    setConfirmResign(false)
    setHint(null)
    setReward(null)
    setReviewOpen(false)
    setFocus(null)
    setGameId(newGameId())
  }

  const restart = () => startNewGame([{ fen: startFen, san: null, uci: null, lastMove: null }])
  // "Redo from this move": a new game from the position before the mistake. It is reported from
  // there, with only the moves played since (see gameReport).
  const redo = (index: number) => startNewGame(redoFrom(plies, index))

  const hintLabel = hint?.stage === 'piece' ? m.hintMove : m.hint
  const hintText = hint?.stage === 'thinking' ? m.hintThinking : hint?.stage === 'piece' ? m.hintPiece : null
  const hintSan = hint?.stage === 'move' ? uciToSan(fen, hint.move) : null

  return (
    <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(340px,440px)] @4xl:gap-8 @4xl:items-start">
      <div className="flex justify-center min-w-0">
        <div className="w-full max-w-[calc(100dvh-13.5rem)] lg:max-w-[calc(100dvh-10rem)] flex flex-col sm:flex-row gap-2 sm:gap-3">
          <EvalBar evaluation={evaluation} orientation={player} />
          <div className="w-full sm:flex-1 min-w-0 aspect-square rounded-[16px] overflow-hidden ring-1 ring-border-default shadow-xl bg-surface-card">
            <div ref={boardRef} className="w-full h-full" />
          </div>
        </div>
      </div>

      <div className="min-w-0 @4xl:sticky @4xl:top-24 flex flex-col gap-4">
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
        <Card className="p-5 flex flex-col gap-5">
          <StatusLine phase={phase} outcome={outcome} player={player} name={level.name} lessonTitle={lessonTitle} />

          {outcome && <SparringRewardNote reward={reward} kind="game" />}

          {phase === 'over' && !reviewOpen && plies.length > 1 && (
            <Button variant="primary" size="lg" onClick={() => setReviewOpen(true)}>
              {m.review.open}
            </Button>
          )}

          {reviewOpen && (
            <SparringReview
              plies={plies}
              player={player}
              getEngine={getEngine}
              gameId={gameId}
              resendGame={resendGame}
              onFocus={setFocus}
              onRedo={redo}
            />
          )}

          {!outcome && phase === 'player' && (
            <div className="flex flex-col gap-2">
              <Button variant="secondary" size="lg" onClick={askHint} disabled={hint?.stage === 'thinking' || hint?.stage === 'move'}>
                <Lightbulb className="w-5 h-5" aria-hidden />
                {hintLabel}
              </Button>
              {(hintText || hintSan) && (
                <p className="text-[17px] text-ink-700">
                  {hintSan ? format(m.hintBest, { move: sanToLanguage(hintSan, locale) }) : hintText}
                </p>
              )}
            </div>
          )}

          {!reviewOpen && <SparringLevelPicker value={levelKey} onChange={setLevelKey} />}

          <MoveList plies={plies} startFen={plies[0].fen} />

          {!outcome && <TypedMoveForm fen={fen} enabled={phase === 'player'} onMove={play} />}

          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={undo} disabled={plies.length === 1 || phase === 'over'}>
              <Undo2 className="w-5 h-5" aria-hidden />
              {m.undo}
            </Button>
            <Button variant="secondary" size="lg" onClick={restart} disabled={plies.length === 1 && !outcome}>
              <RefreshCcw className="w-5 h-5" aria-hidden />
              {m.restart}
            </Button>
          </div>

          {!outcome && plies.length > 1 && (
            confirmResign ? (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="danger" size="lg" onClick={() => setResigned(true)}>
                  {m.resignConfirm}
                </Button>
                <Button variant="ghost" size="lg" onClick={() => setConfirmResign(false)}>
                  {m.resignCancel}
                </Button>
              </div>
            ) : (
              <Button variant="ghost" size="lg" onClick={() => setConfirmResign(true)}>
                <Flag className="w-5 h-5" aria-hidden />
                {m.resign}
              </Button>
            )
          )}
        </Card>

        <SparringStartPicker courses={courses} level={levelKey} player={player} />

        <p className="text-[17px] text-ink-600">
          {m.engine}{' '}
          <Link href="/licencas" className="underline underline-offset-2 hover:text-ink-900">
            {m.licenses}
          </Link>
        </p>

        <Link href={back.href} className="inline-flex items-center gap-2 self-start text-[17px] font-semibold text-ink-600 hover:text-ink-900 transition-colors">
          <ArrowLeft className="w-5 h-5" aria-hidden />
          {back.target === 'lesson' ? m.backToLesson : m.backToOpenings}
        </Link>
      </div>
    </div>
  )
}

function StatusLine({
  phase,
  outcome,
  player,
  name,
  lessonTitle,
}: {
  phase: Phase
  outcome: SparringOutcome | null
  player: SparringColor
  name: string
  lessonTitle: string | null
}) {
  const { t } = useI18n()
  const m = t.chess.sparring
  if (outcome) {
    const title = outcome.reason === 'resigned' ? m.resigned : outcome.result === 'win' ? m.win : outcome.result === 'loss' ? format(m.loss, { name }) : m.draw
    return (
      <div role="status">
        <p className={cn('font-display font-semibold text-[24px]', outcome.result === 'win' ? 'text-success' : 'text-ink-900')}>{title}</p>
        <p className="text-[17px] text-ink-600 mt-0.5">
          {m.outcome[outcome.reason]} {m.tryAgain}
        </p>
      </div>
    )
  }

  return (
    <div>
      <p className={cn('font-display font-semibold text-[24px] text-ink-900', phase === 'engine' && 'motion-safe:animate-pulse')}>
        {phase === 'engine' ? format(m.thinking, { name }) : m.yourTurn}
      </p>
      <p className="text-[17px] text-ink-600">
        {player === 'white' ? m.playingWhite : m.playingBlack}
        {lessonTitle && <> {format(m.start.fromLesson, { lesson: lessonTitle })}</>}
      </p>
    </div>
  )
}

// Typing the move, for the keyboard and the screen reader: the same parser as the lessons.
function TypedMoveForm({ fen, enabled, onMove }: { fen: string; enabled: boolean; onMove: (uci: string) => void }) {
  const { t, locale } = useI18n()
  const k = t.chess.keyboard
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!enabled) {
      setError(k.wait)
      return
    }
    const result = parseTypedMove(text, fen, [locale])
    if (!result.ok) {
      setError(result.reason === 'empty' ? k.empty : format(k[result.reason], { input: text.trim() }))
      return
    }
    setError(null)
    setText('')
    onMove(result.move.from + result.move.to + (result.move.promotion ?? ''))
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <label htmlFor="sparring-typed-move" className="text-[17px] font-semibold text-ink-700">
        {k.field}
      </label>
      <div className="flex gap-2">
        <input
          id="sparring-typed-move"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={k.placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'sparring-typed-move-error' : undefined}
          className="min-w-0 flex-1 h-12 rounded-[6px] bg-surface-card px-3 text-[17px] text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)]"
        />
        <Button type="submit" variant="secondary" size="lg">
          {k.play}
        </Button>
      </div>
      {error && (
        <p id="sparring-typed-move-error" role="alert" className="text-[17px] text-danger-strong">
          {error}
        </p>
      )}
    </form>
  )
}

// Numbers follow the position's own move counter, so a game started at move 7 reads "7.Dxg4".
// Spelled out, each move number gets its own line, since the words are long.
function MoveList({ plies, startFen }: { plies: Ply[]; startFen: string }) {
  const notation = useNotationStyle()
  const { t, locale } = useI18n()
  const rows = moveRows(
    plies.slice(1).map((ply) => sanToLanguage(ply.san ?? '', locale)),
    startFen,
  )

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-[17px] font-semibold text-ink-700">{t.chess.sparring.moves}</p>
        <NotationToggle />
      </div>
      {rows.length === 0 ? (
        <p className="text-[17px] text-ink-500">{t.chess.sparring.noMoves}</p>
      ) : notation === 'words' ? (
        <ol className="text-[17px] leading-relaxed text-ink-700 max-h-40 overflow-y-auto">
          {rows.map((row) => (
            <li key={row.number}>
              <span className="font-semibold text-ink-500">{row.number}.</span> {row.white ? sanToWords(row.white, locale) : '...'}
              {row.black && `, ${sanToWords(row.black, locale)}`}
            </li>
          ))}
        </ol>
      ) : (
        <p className="moves text-[17px] leading-relaxed text-ink-900 break-words max-h-40 overflow-y-auto">
          {rows.map((row) => (row.white ? `${row.number}.${row.white}${row.black ? ` ${row.black}` : ''}` : `${row.number}...${row.black}`)).join(' ')}
        </p>
      )}
    </div>
  )
}
