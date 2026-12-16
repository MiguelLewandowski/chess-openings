'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import { Chess } from 'chess.js'
import { ArrowLeft, RefreshCcw, Undo2 } from 'lucide-react'
import { Button, Card } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { SPARRING_LEVELS, moveRows, sideToMove, sparringOutcome, type SparringColor, type SparringLevel, type SparringOutcome, type PlayBackLink } from '@/lib/sparring'
import { StockfishEngine } from '@/lib/stockfish'
import { useEngineEvaluation } from '@/hooks/useEngineEvaluation'
import EvalBar from './EvalBar'
import { NotationToggle } from './NotationToggle'
import { useNotationStyle } from '@/lib/notation-preference'
import { sanToLanguage, sanToWords } from '@/lib/notation-words'
import { useI18n } from '@/i18n/client'

interface Ply {
  fen: string
  san: string | null
  lastMove: [Key, Key] | null
}

type Phase = 'player' | 'engine' | 'over'

// Deeper than in the lessons: here the bar is the live read of a real game.
const SPARRING_EVAL_DEPTH = 16

// Free play against the in-browser Stockfish, starting from a position of a lesson. It keeps
// its own state instead of the GameStore: there is no line to follow and nothing is scored.
// Outside a course, its moves are written in the interface language.
export default function SparringBoard({
  startFen,
  player,
  back,
}: {
  startFen: string
  player: SparringColor
  // The page's way out: the lesson it came from, or the openings.
  back: PlayBackLink
}) {
  const [plies, setPlies] = useState<Ply[]>([{ fen: startFen, san: null, lastMove: null }])
  const [level, setLevel] = useState<SparringLevel>('medium')
  const boardRef = useRef<HTMLDivElement>(null)
  const cgRef = useRef<Api | null>(null)
  const engineRef = useRef<StockfishEngine | null>(null)
  const { t } = useI18n()

  const fen = plies[plies.length - 1].fen
  const outcome = sparringOutcome(plies.map((p) => p.fen), player)
  const phase: Phase = outcome ? 'over' : sideToMove(fen) === player ? 'player' : 'engine'
  // A second engine, at full strength: the opponent's is weakened by its Skill Level.
  const evaluation = useEngineEvaluation(fen, { enabled: true, depth: SPARRING_EVAL_DEPTH })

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
      events: {
        move: (orig, dest) => {
          // Chessground only offers legal destinations, so this always lands; promotion is
          // always to a queen, like in the lessons.
          setPlies((prev) => {
            const result = ChessWrapper.playMove(prev[prev.length - 1].fen, { from: orig, to: dest, promotion: 'q' })
            if (!result) return prev
            return [...prev, { fen: result.newFen, san: result.moveDetails.san, lastMove: [orig, dest] }]
          })
        },
      },
    })
    return () => {
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [startFen, player])

  useEffect(() => {
    const last = plies[plies.length - 1]
    cgRef.current?.set({
      fen: last.fen,
      turnColor: sideToMove(last.fen),
      lastMove: last.lastMove ?? undefined,
      check: new Chess(last.fen).inCheck(),
      movable: { color: player, free: false, dests: phase === 'player' ? ChessWrapper.getLegalMovesMap(last.fen) : new Map() },
    })
  }, [plies, phase, player])

  useEffect(() => {
    if (phase !== 'engine' || !engineRef.current) return
    let current = true
    const { skill, movetimeMs } = SPARRING_LEVELS[level]
    engineRef.current.bestMove(fen, { skill, movetimeMs }).then((move) => {
      if (!current || !move) return
      const result = ChessWrapper.playMove(fen, move)
      if (!result) return
      setPlies((prev) => [...prev, { fen: result.newFen, san: result.moveDetails.san, lastMove: [move.from as Key, move.to as Key] }])
    })
    return () => {
      current = false
      engineRef.current?.cancel()
    }
  }, [phase, fen, level])

  // Back to the student's previous turn: drops the engine's reply (if it came) and the
  // student's own move. Never past the starting position.
  const undo = () =>
    setPlies((prev) => {
      let next = prev.slice(0, Math.max(1, prev.length - 1))
      while (next.length > 1 && sideToMove(next[next.length - 1].fen) !== player) next = next.slice(0, -1)
      return next
    })

  const restart = () => setPlies([{ fen: startFen, san: null, lastMove: null }])

  return (
    <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] @4xl:gap-8 @4xl:items-start">
      <div className="flex justify-center min-w-0">
        <div className="w-full max-w-[calc(100dvh-13.5rem)] lg:max-w-[calc(100dvh-10rem)] flex flex-col sm:flex-row gap-2 sm:gap-3">
          <EvalBar evaluation={evaluation} orientation={player} />
          <div className="w-full sm:flex-1 min-w-0 aspect-square rounded-[16px] overflow-hidden ring-1 ring-border-default shadow-xl bg-surface-card">
            <div ref={boardRef} className="w-full h-full" />
          </div>
        </div>
      </div>

      <div className="min-w-0 @4xl:sticky @4xl:top-24 flex flex-col gap-4">
        <Card className="p-5 flex flex-col gap-5">
          <StatusLine phase={phase} outcome={outcome} player={player} />

          <div>
            <p className="text-caption font-semibold text-ink-700 mb-2">{t.chess.sparring.strength}</p>
            <div role="radiogroup" aria-label={t.chess.sparring.strength} className="grid grid-cols-3 gap-1 p-1 rounded-[10px] bg-surface-sunken">
              {(Object.keys(SPARRING_LEVELS) as SparringLevel[]).map((key) => (
                <button
                  key={key}
                  role="radio"
                  aria-checked={level === key}
                  onClick={() => setLevel(key)}
                  className={cn(
                    'h-9 rounded-[8px] text-caption font-semibold transition-colors',
                    level === key ? 'bg-surface-card text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-900',
                  )}
                >
                  {t.chess.sparring.levels[key]}
                </button>
              ))}
            </div>
          </div>

          <MoveList plies={plies} startFen={startFen} />

          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={undo} disabled={plies.length === 1}>
              <Undo2 className="w-4 h-4" />
              {t.chess.sparring.undo}
            </Button>
            <Button variant="secondary" onClick={restart} disabled={plies.length === 1}>
              <RefreshCcw className="w-4 h-4" />
              {t.chess.sparring.restart}
            </Button>
          </div>
        </Card>

        <Link
          href={back.href}
          className="inline-flex items-center gap-2 self-start text-caption font-semibold text-ink-500 hover:text-ink-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {back.target === 'lesson' ? t.chess.sparring.backToLesson : t.chess.sparring.backToOpenings}
        </Link>
      </div>
    </div>
  )
}

function StatusLine({ phase, outcome, player }: { phase: Phase; outcome: SparringOutcome | null; player: SparringColor }) {
  const { t } = useI18n()
  const m = t.chess.sparring
  if (outcome) {
    const title = outcome.result === 'win' ? m.win : outcome.result === 'loss' ? m.loss : m.draw
    return (
      <div>
        <p className={cn('font-display font-semibold text-sub', outcome.result === 'win' ? 'text-success' : 'text-ink-900')}>
          {title}
        </p>
        <p className="text-caption text-ink-500 mt-0.5">{m.outcome[outcome.reason]} {m.tryAgain}</p>
      </div>
    )
  }

  return (
    <div>
      <p className={cn('font-display font-semibold text-sub text-ink-900', phase === 'engine' && 'motion-safe:animate-pulse')}>
        {phase === 'engine' ? m.thinking : m.yourTurn}
      </p>
      <p className="text-caption text-ink-600">{player === 'white' ? m.playingWhite : m.playingBlack}</p>
    </div>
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
        <p className="text-caption font-semibold text-ink-700">{t.chess.sparring.moves}</p>
        <NotationToggle />
      </div>
      {rows.length === 0 ? (
        <p className="text-caption text-ink-400">{t.chess.sparring.noMoves}</p>
      ) : notation === 'words' ? (
        <ol className="text-caption leading-relaxed text-ink-700 max-h-32 overflow-y-auto">
          {rows.map((row) => (
            <li key={row.number}>
              <span className="font-semibold text-ink-500">{row.number}.</span>{' '}
              {row.white ? sanToWords(row.white, locale) : '...'}
              {row.black && `, ${sanToWords(row.black, locale)}`}
            </li>
          ))}
        </ol>
      ) : (
        <p className="moves text-caption leading-relaxed text-ink-900 break-words max-h-32 overflow-y-auto">
          {rows
            .map((row) => (row.white ? `${row.number}.${row.white}${row.black ? ` ${row.black}` : ''}` : `${row.number}...${row.black}`))
            .join(' ')}
        </p>
      )}
    </div>
  )
}
