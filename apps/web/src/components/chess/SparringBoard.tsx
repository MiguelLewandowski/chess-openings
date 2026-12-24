'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import Link from 'next/link'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import { Chess } from 'chess.js'
import { ArrowLeft, Flag, Lightbulb, RefreshCcw, Scale, Undo2, Users, X } from 'lucide-react'
import { isUnaidedGame, type SparringReward, type TrailProgress } from '@chess-openings/domain'
import { PhaseClosedNote, SeeTrailLink, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { TRAIL_PATH } from '@/lib/trail'
import { Button, buttonClasses } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { material, stepView } from '@/lib/game-panel'
import { NO_HELP, gameReport, plyAfter, redoFrom, sideToMove, sparringOutcome, type GameHelpCount, type Ply, type SparringColor, type SparringOutcome, type SparringReport, type PlayBackLink } from '@/lib/sparring'
import { browserSessionStorage } from '@/lib/pending-completion'
import { readSavedGame, saveGame, type SavedGame } from '@/lib/saved-game'
import { botLevel, chooseBotMove, networkTemperature, slipRateAt, type BotLevelKey } from '@/lib/sparring-bot'
import { uciToSan } from '@/lib/sparring-review'
import { parseTypedMove } from '@/lib/typed-move'
import { MaiaPlayer } from '@/lib/maia-player'
import { StockfishEngine } from '@/lib/stockfish'
import { useEngineEvaluation } from '@/hooks/useEngineEvaluation'
import { useMoveSounds } from '@/hooks/useMoveSounds'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { sounds } from '@/lib/sound'
import { sparringEndSound } from '@/lib/sound-cues'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { recordSparringGameAction, type SparringActionResult } from '@/app/actions/sparring.actions'
import { NotationToggle } from './NotationToggle'
import { ReviewComment, ReviewFinish, SparringRewardNote, useMomentArrows, useSparringReview } from './SparringReview'
import { BoardColumn, GameBoardFrame, GameEvalBar, PlayScreen, PlayerBar } from './GameScreen'
import { GameMoveList, GameNav } from './GameMoves'
import { GameBookNoteText } from './GameBookNoteText'
import { sanToLanguage, sanToWords } from '@/lib/notation-words'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

type Phase = 'player' | 'engine' | 'over'

// Deeper than in the lessons: here the bar is the live read of a real game.
const SPARRING_EVAL_DEPTH = 16
// The hint asks the engine at full strength, a little deeper than the bot looks.
const HINT_DEPTH = 12
// A reply under this long feels like a machine slamming the move down.
const MIN_REPLY_MS = 600

type Hint = { stage: 'thinking' } | { stage: 'piece' | 'move'; move: string }

const newGameId = () => crypto.randomUUID()

// The score of a finished game, from White's side, as in a PGN.
function resultScore(outcome: SparringOutcome, player: SparringColor): string {
  if (outcome.result === 'draw') return '½-½'
  const whiteWon = (outcome.result === 'win') === (player === 'white')
  return whiteWon ? '1-0' : '0-1'
}

// Typing in a field must not move through the game.
function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
}

// Free play against the in-browser Stockfish, from the start or from the end of a lesson. It
// keeps its own state instead of the GameStore: there is no line to follow, and saves it in the tab
// so a reload finds the game where it was. The bot's move comes
// from the engine's best candidates and the chosen level's error profile (see sparring-bot);
// a finished game is sent to the API, which pays XP for playing, never for winning.
//
// The screen follows Lichess and Chess.com: the board as big as the window allows, the bot's bar
// above it and the student's below, and beside it a panel with the move list (any move can be
// looked at again, also with the arrow keys), the actions and, after the game, the review.
interface SparringBoardProps {
  // Names this game among the ones the tab may have kept (see saved-game).
  address: string
  startFen: string
  player: SparringColor
  level: BotLevelKey
  // The lesson the game came from, stored with it.
  lessonId: string | null
  // The page's way out: the lesson it came from, or the openings.
  back: PlayBackLink
  lessonTitle: string | null
  guest: boolean
  userName: string | null
  // Opened as a step of the beginner trail: the trail as the page opened, so the end of a game
  // that counts leads straight to the next step.
  trail?: TrailProgress | null
}

const nothingToWatch = () => () => {}

// The server cannot see the tab, so the page arrives with a new game and a kept one takes its place
// right after. Read while this first renders, before the new game writes over it.
export default function SparringBoard(props: SparringBoardProps) {
  const [kept] = useState(() => readSavedGame(browserSessionStorage(), props.address))
  const saved = useSyncExternalStore(nothingToWatch, () => kept, () => null)
  return <SparringGame key={saved ? 'kept' : 'new'} saved={saved} {...props} />
}

function SparringGame({ address, startFen, player, level: levelKey, lessonId, back, lessonTitle, guest, userName, trail, saved }: SparringBoardProps & { saved: SavedGame | null }) {
  const [plies, setPlies] = useState<Ply[]>(saved?.plies ?? [{ fen: startFen, san: null, uci: null, lastMove: null }])
  const [resigned, setResigned] = useState(saved?.resigned ?? false)
  const [help, setHelp] = useState<GameHelpCount>(saved?.help ?? NO_HELP)
  const [evalOn, setEvalOn] = useState(false)
  const [confirmResign, setConfirmResign] = useState(false)
  const [hint, setHint] = useState<Hint | null>(null)
  const [gameId, setGameId] = useState(() => saved?.gameId ?? newGameId())
  const [reward, setReward] = useState<SparringReward | 'failed' | null>(saved?.reward ?? null)
  const [reviewOn, setReviewOn] = useState(false)
  // The ply looked at, or null for the live position.
  const [viewed, setViewed] = useState<number | null>(null)
  const [overlayClosed, setOverlayClosed] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const boardRef = useRef<HTMLDivElement>(null)
  const cgRef = useRef<Api | null>(null)
  const engineRef = useRef<StockfishEngine | null>(null)
  const networkRef = useRef<MaiaPlayer | null>(null)
  const recordedRef = useRef<string | null>(saved?.reward ? saved.gameId : null)
  // The last game sent, to send it again when its review finds the API never got it.
  const reportRef = useRef<SparringReport | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const { t, locale } = useI18n()
  const m = t.chess.sparring
  const g = m.game
  const level = botLevel(levelKey)
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)

  const last = plies.length - 1
  const viewedPly = viewed ?? last
  const fen = plies[last].fen
  // What the board opens with, so a kept game does not fly its pieces in from the start.
  const [firstShown] = useState(fen)
  const boardOutcome = sparringOutcome(plies.map((p) => p.fen), player)
  const outcome: SparringOutcome | null = boardOutcome ?? (resigned ? { result: 'loss', reason: 'resigned' } : null)
  const phase: Phase = outcome ? 'over' : sideToMove(fen) === player ? 'player' : 'engine'
  const getEngine = useCallback(() => engineRef.current, [])
  const review = useSparringReview({ plies, player, getEngine, enabled: reviewOn })
  // On a costly move of the review, the board shows the position before it, with both arrows.
  const focus = useMomentArrows(review, viewedPly)
  const shownIndex = focus ? focus.index : viewedPly
  const shownFen = plies[shownIndex].fen
  // The bar gives every mistake away as it happens: off until asked for, and not offered in a game
  // of the trail, which proves what the student does alone. The review of a finished game has it.
  const showEval = evalOn || reviewOn
  // A second engine, at full strength, for the bar: the opponent's only lists candidates.
  const evaluation = useEngineEvaluation(shownFen, { enabled: showEval, depth: SPARRING_EVAL_DEPTH })
  const balance = material(shownFen)
  const botColor: SparringColor = player === 'white' ? 'black' : 'white'
  useMoveSounds(shownFen, player)
  const marked = new Set(review?.stage === 'ready' ? review.byPly.keys() : [])

  const play = useCallback((uci: string) => {
    setPlies((prev) => {
      const next = plyAfter(prev[prev.length - 1].fen, uci)
      return next ? [...prev, next] : prev
    })
    setHint(null)
    setViewed(null)
  }, [])

  // Looking at the last move is the live position.
  const view = useCallback((ply: number) => setViewed(ply >= last ? null : ply), [last])

  useEffect(() => {
    const engine = new StockfishEngine()
    const network = new MaiaPlayer()
    engineRef.current = engine
    networkRef.current = network
    return () => {
      engine.terminate()
      network.terminate()
    }
  }, [])

  useEffect(() => {
    if (!boardRef.current || cgRef.current) return
    cgRef.current = Chessground(boardRef.current, {
      fen: firstShown,
      orientation: player,
      animation: { enabled: !prefersReducedMotion() },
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
  }, [firstShown, player, play])

  // The board shows the live game or the move looked at; on a costly move of the review, the
  // position before it with the move played (red) and the better one (green).
  const live = viewed === null && !focus
  useEffect(() => {
    const shown = plies[shownIndex]
    const shapes: DrawShape[] = []
    if (focus) {
      shapes.push({ orig: focus.played.slice(0, 2) as Key, dest: focus.played.slice(2, 4) as Key, brush: 'red' })
      shapes.push({ orig: focus.best.slice(0, 2) as Key, dest: focus.best.slice(2, 4) as Key, brush: 'green' })
    } else if (live && hint && hint.stage !== 'thinking') {
      const from = hint.move.slice(0, 2) as Key
      shapes.push(hint.stage === 'piece' ? { orig: from, brush: 'green' } : { orig: from, dest: hint.move.slice(2, 4) as Key, brush: 'green' })
    }
    cgRef.current?.set({
      fen: shown.fen,
      turnColor: sideToMove(shown.fen),
      lastMove: (shown.lastMove as [Key, Key] | null) ?? undefined,
      check: new Chess(shown.fen).inCheck(),
      movable: { color: player, free: false, dests: live && phase === 'player' ? ChessWrapper.getLegalMovesMap(shown.fen) : new Map() },
    })
    cgRef.current?.setAutoShapes(shapes)
  }, [plies, shownIndex, phase, player, focus, hint, live])

  // The bot's move: the network that plays like people where the level uses it; otherwise, or when
  // it is late, the engine lists its candidates and the level picks one.
  useEffect(() => {
    if (phase !== 'engine') return
    let current = true
    const started = Date.now()
    const engineMove = async () => {
      const candidates = await engineRef.current?.candidates(fen, { depth: level.depth, multiPv: level.multiPv })
      if (!candidates) return null
      const legalMoves = new Chess(fen).moves({ verbose: true }).map((mv) => mv.from + mv.to + (mv.promotion ?? ''))
      return chooseBotMove({ candidates, legalMoves, level: { ...level, slipRate: slipRateAt(fen, level) }, random: Math.random })
    }
    const reply = async () => {
      const temperature = networkTemperature(fen, level)
      const network = temperature === null ? null : await networkRef.current?.move(plies.map((p) => p.fen), temperature, Math.random)
      if (!current) return
      const move = network ?? (await engineMove())
      if (!current || !move) return
      const wait = MIN_REPLY_MS - (Date.now() - started)
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
      if (!current) return
      const san = uciToSan(fen, move)
      play(move)
      if (san) setAnnouncement(format(m.opponentMoved, { name: level.name, move: sanToWords(sanToLanguage(san, locale), locale) }))
    }
    void reply()
    return () => {
      current = false
      engineRef.current?.cancel()
    }
  }, [phase, fen, plies, level, play, locale, m.opponentMoved])

  // A finished game goes to the API once (per game id).
  const endReason = outcome?.reason ?? null
  // The end of the game sounds once, after the last move's own knock: a marimba run when the
  // student mates, the settled chord otherwise (mated, a draw, resigned).
  const endSound = outcome ? sparringEndSound(outcome) : null
  useEffect(() => {
    if (!endSound) return
    const id = window.setTimeout(endSound === 'mate' ? sounds.mate : sounds.gameEnd, 350)
    return () => window.clearTimeout(id)
  }, [endSound, gameId])

  useEffect(() => {
    if (!endReason || recordedRef.current === gameId) return
    recordedRef.current = gameId
    const report = gameReport({ gameId, plies, player, resigned: endReason === 'resigned', level: levelKey, help, lessonId })
    reportRef.current = report
    recordSparringGameAction(report).then((result) => setReward(result.status === 'ok' ? result.reward : result.status === 'signed-out' ? null : 'failed'))
  }, [endReason, gameId, plies, player, levelKey, help, lessonId])

  useEffect(() => {
    saveGame(browserSessionStorage(), address, { gameId, plies, resigned, help, reward: reward === 'failed' ? null : reward })
  }, [address, gameId, plies, resigned, help, reward])

  // Only a whole game from the start counts for the trail (the API says which): then the trail
  // is read again to name the next step; otherwise the end says why it did not count.
  // Absent in a game saved before the book was compared.
  const bookNote = reward !== null && reward !== 'failed' ? (reward.book ?? null) : null
  const trailGame = !onTrail || reward === null ? null : reward === 'failed' ? 'unsaved' : reward.countsForTrail ? 'counted' : 'not-counted'
  useEffect(() => {
    if (trailGame === 'counted') void readTrail()
  }, [trailGame, readTrail])

  // The arrow keys move through the game anywhere on the page, as on Lichess; Escape closes the
  // end-of-game card.
  const showOverlay = outcome !== null && !overlayClosed && !reviewOn
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target)) return
      if (event.key === 'Escape' && showOverlay) {
        setOverlayClosed(true)
        return
      }
      const next = stepView(event.key, viewedPly, last)
      if (next === null) return
      event.preventDefault()
      view(next)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [viewedPly, last, view, showOverlay])

  useEffect(() => {
    if (showOverlay) dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [showOverlay])

  const resendGame = useCallback(async (): Promise<SparringActionResult> => {
    const report = reportRef.current
    if (!report) return { status: 'error' }
    const result = await recordSparringGameAction(report)
    if (result.status === 'ok') setReward(result.reward)
    return result
  }, [])

  const askHint = async () => {
    if (phase !== 'player' || !engineRef.current) return
    setViewed(null)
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
    setHelp((h) => ({ ...h, hints: h.hints + 1 }))
    setAnnouncement(m.hintPiece)
  }

  // Back to the student's previous turn: drops the engine's reply (if it came) and the
  // student's own move. Never past the starting position.
  const undo = () => {
    setHint(null)
    setHelp((h) => ({ ...h, undos: h.undos + 1 }))
    setViewed(null)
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
    setReviewOn(false)
    setViewed(null)
    setOverlayClosed(false)
    setGameId(newGameId())
    setHelp({ ...NO_HELP, evalShown: evalOn })
  }

  const toggleEval = () => {
    setEvalOn(!evalOn)
    if (!outcome) setHelp((h) => ({ ...h, evalShown: true }))
  }

  const restart = () => startNewGame([{ fen: startFen, san: null, uci: null, lastMove: null }])
  // "Redo from this move": a new game from the position before the mistake. It is reported from
  // there, with only the moves played since (see gameReport).
  const redo = (index: number) => startNewGame(redoFrom(plies, index))
  const openReview = () => {
    setReviewOn(true)
    setOverlayClosed(true)
  }

  const changeOpponentHref = `/play?trocar&level=${level.key}${back.target === 'openings' ? '' : `&from=${encodeURIComponent(back.href)}`}`
  const backLabel = back.target === 'lesson' ? m.backToLesson : back.target === 'course' ? m.backToCourse : back.target === 'trail' ? t.trail.backToTrail : m.backToOpenings
  let outcomeTitle: string | null = null
  if (outcome) {
    if (outcome.reason === 'resigned') outcomeTitle = m.resigned
    else if (outcome.result === 'win') outcomeTitle = m.win
    else if (outcome.result === 'loss') outcomeTitle = format(m.loss, { name: level.name })
    else outcomeTitle = m.draw
  }
  const hintText = hint?.stage === 'thinking' ? m.hintThinking : hint?.stage === 'piece' ? m.hintPiece : null
  const hintSan = hint?.stage === 'move' ? uciToSan(fen, hint.move) : null
  // The rule of the proof, said while it can still be kept; the first game of all has none (any
  // result counts), so it is left out until that step is done.
  const provesWin = onTrail && (trail?.phases.some((phase) => phase.steps.some((step) => step.key === 'first-game' && step.done)) ?? false)
  const unaided = isUnaidedGame(help)
  // On a phone the rule takes the place of the empty move list; once the game is on, only its loss is said.
  const ruleFirst = provesWin && unaided && plies.length === 1
  const aidedWin = trailGame === 'counted' && outcome?.result === 'win' && !unaided
  const showComment = review !== null || hintText !== null || hintSan !== null || (outcome !== null && !showOverlay)

  const action = 'w-full justify-start gap-1.5 px-2.5 whitespace-nowrap'
  // On a phone the four actions are one row of icon over word, so the whole game fits without scrolling.
  const move = cn(action, 'max-sm:h-13 max-sm:flex-col max-sm:justify-center max-sm:gap-0.5 max-sm:px-0.5 max-sm:text-[16px] max-sm:leading-none')

  const toggles = (
    <>
      {back.target !== 'trail' && !reviewOn && (
        <button
          type="button"
          aria-pressed={evalOn}
          aria-label={g.evalToggle}
          title={evalOn ? g.evalOn : g.evalOff}
          onClick={toggleEval}
          className={cn(
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] transition-colors hover:bg-surface-sunken hover:text-ink-900',
            evalOn ? 'bg-surface-sunken text-ink-900' : 'text-ink-500',
          )}
        >
          <Scale className="h-4 w-4" aria-hidden />
        </button>
      )}
      <SoundToggle />
    </>
  )

  return (
    <PlayScreen
      guest={guest}
      board={
        <BoardColumn
          top={
            <PlayerBar
              name={level.name}
              rating={level.rating}
              bot
              color={botColor}
              material={balance[botColor]}
              status={phase === 'engine' ? g.thinking : null}
            />
          }
          bottom={
            <PlayerBar
              name={userName || g.you}
              bot={false}
              color={player}
              material={balance[player]}
              status={phase === 'player' && viewed === null ? m.yourTurn : null}
            />
          }
          evalBar={showEval && <GameEvalBar evaluation={evaluation} orientation={player} />}
        >
          <GameBoardFrame>
            <div ref={boardRef} className="h-full w-full" />
          </GameBoardFrame>
          {showOverlay && outcome && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-black/35 p-4">
              <div
                ref={dialogRef}
                role="dialog"
                aria-labelledby="sparring-result"
                className="relative w-full max-w-[20rem] rounded-[12px] bg-surface-card p-5 shadow-xl ring-1 ring-border-default"
              >
                <button
                  type="button"
                  onClick={() => setOverlayClosed(true)}
                  aria-label={g.close}
                  title={g.close}
                  className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-[6px] text-ink-500 hover:bg-surface-sunken hover:text-ink-900"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
                <p
                  id="sparring-result"
                  className={cn('pr-8 font-display text-[26px] font-semibold leading-tight', outcome.result === 'win' ? 'text-success' : 'text-ink-900')}
                >
                  {outcomeTitle}
                </p>
                <p className="mt-1 text-[17px] text-ink-600">
                  {resultScore(outcome, player)} · {m.outcome[outcome.reason]}
                </p>
                <div className="mt-2">
                  <SparringRewardNote reward={reward} kind="game" />
                </div>
                {bookNote && <GameBookNoteText note={bookNote} onRedo={redo} className="mt-2" />}
                {trailGame === 'counted' && <PhaseClosedNote read={trailRead} />}
                {aidedWin && <p className="mt-2 text-[16px] leading-snug text-ink-700">{t.trail.wonWithHelp}</p>}
                {trailGame === 'not-counted' && <p className="mt-2 text-[16px] leading-snug text-ink-700">{t.trail.gameNotCounted}</p>}
                {trailGame === 'counted' ? (
                  <div className="mt-4 flex flex-col gap-2">
                    <TrailNextButton read={trailRead} size="md" className="w-full" />
                    <div className="grid grid-cols-2 gap-2">
                      {plies.length > 1 && (
                        <Button variant="secondary" size="md" onClick={openReview}>
                          {g.review}
                        </Button>
                      )}
                      <Button variant="secondary" size="md" onClick={restart} className={plies.length > 1 ? undefined : 'col-span-2'}>
                        {g.newGame}
                      </Button>
                    </div>
                    <SeeTrailLink className="self-center py-1 text-[16px] font-semibold text-accent underline-offset-4 hover:underline" />
                  </div>
                ) : trailGame === 'unsaved' ? (
                  // The game was not saved: the trail did not move, so the way on is the trail.
                  <div className="mt-4 flex flex-col gap-2">
                    <Link data-autofocus href={TRAIL_PATH} className={buttonClasses({ size: 'md', className: 'w-full' })}>
                      {t.trail.seeTrail}
                    </Link>
                    <div className="grid grid-cols-2 gap-2">
                      {plies.length > 1 && (
                        <Button variant="secondary" size="md" onClick={openReview}>
                          {g.review}
                        </Button>
                      )}
                      <Button variant="secondary" size="md" onClick={restart} className={plies.length > 1 ? undefined : 'col-span-2'}>
                        {g.newGame}
                      </Button>
                    </div>
                  </div>
                ) : trailGame === 'not-counted' ? (
                  <div className="mt-4 flex flex-col gap-2">
                    <Button data-autofocus variant="primary" size="md" onClick={restart} className="w-full">
                      <RefreshCcw className="h-5 w-5" aria-hidden />
                      {g.newGame}
                    </Button>
                    {plies.length > 1 && (
                      <Button variant="secondary" size="md" onClick={openReview} className="w-full">
                        {g.review}
                      </Button>
                    )}
                    <SeeTrailLink className="self-center py-1 text-[16px] font-semibold text-accent underline-offset-4 hover:underline" />
                  </div>
                ) : (
                <div className="mt-4 flex flex-col gap-2">
                  {plies.length > 1 && (
                    <Button data-autofocus variant="primary" size="md" onClick={openReview} className="w-full">
                      {g.review}
                    </Button>
                  )}
                  <Button data-autofocus={plies.length > 1 ? undefined : true} variant="secondary" size="md" onClick={restart} className="w-full">
                    <RefreshCcw className="h-5 w-5" aria-hidden />
                    {g.newGame}
                  </Button>
                  <Link href={changeOpponentHref} className={buttonClasses({ variant: 'ghost', size: 'md', className: 'w-full' })}>
                    <Users className="h-5 w-5" aria-hidden />
                    {g.changeOpponent}
                  </Link>
                </div>
                )}
              </div>
            </div>
          )}
        </BoardColumn>
      }
      panel={
        <section aria-label={t.openings.play.title} className="flex h-full flex-col rounded-[10px] bg-surface-card ring-1 ring-border-subtle overflow-hidden">
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          {/* On a phone the way back sits beside the moves (below), so the whole game fits the screen. */}
          <header className="flex max-sm:hidden items-center gap-2 border-b border-border-subtle px-2 py-1.5">
            <Link
              href={back.href}
              aria-label={backLabel}
              title={backLabel}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] text-ink-600 hover:bg-surface-sunken hover:text-ink-900"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </Link>
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold text-ink-700" title={lessonTitle ?? undefined}>
              {lessonTitle ? format(m.start.fromLesson, { lesson: lessonTitle }) : m.moves}
            </h1>
            <NotationToggle className="shrink-0" />
          </header>

          <div className="min-h-0 lg:flex-1 max-sm:flex max-sm:items-center max-sm:pr-1">
            <Link
              href={back.href}
              aria-label={backLabel}
              title={backLabel}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] text-ink-600 hover:text-ink-900 sm:hidden"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </Link>
            {ruleFirst && <p className="flex-1 py-1.5 text-[16px] leading-snug text-ink-700 sm:hidden">{t.trail.proofRule}</p>}
            <div className={cn('min-h-0 min-w-0 flex-1 lg:h-full', ruleFirst && 'max-sm:hidden')}>
              <GameMoveList
                sans={plies.slice(1).map((p) => p.san ?? '')}
                startFen={plies[0].fen}
                viewed={viewedPly}
                marked={marked}
                result={outcome ? resultScore(outcome, player) : null}
                onView={view}
              />
            </div>
            <div className="flex shrink-0 sm:hidden">{toggles}</div>
          </div>

          {showComment && (
            // The result was read on its card: on a phone, repeating it would push the buttons off the screen.
            <div className={cn('lg:max-h-[45%] overflow-y-auto border-t border-border-subtle px-3 py-2.5', outcome && !review && 'max-sm:hidden')}>
              {review ? (
                <ReviewComment review={review} viewed={viewedPly} onRedo={redo} />
              ) : outcome ? (
                <div role="status" className="flex flex-col gap-0.5">
                  <p className={cn('font-display text-[20px] font-semibold', outcome.result === 'win' ? 'text-success' : 'text-ink-900')}>{outcomeTitle}</p>
                  <p className="text-[16px] text-ink-600">{m.outcome[outcome.reason]}</p>
                  <SparringRewardNote reward={reward} kind="game" />
                  {bookNote && <GameBookNoteText note={bookNote} onRedo={redo} className="mt-1" />}
                </div>
              ) : (
                <p className="text-[17px] text-ink-700" role="status">
                  {hintSan ? format(m.hintBest, { move: sanToLanguage(hintSan, locale) }) : hintText}
                </p>
              )}
            </div>
          )}

          <div className="flex max-sm:hidden items-center gap-1 border-t border-border-subtle px-1.5 py-1">
            <div className="min-w-0 flex-1">
              <GameNav viewed={viewedPly} last={last} onView={view} />
            </div>
            {toggles}
          </div>

          {/* On a phone the result's card has these same buttons: they only show once it is closed. */}
          <div className={cn('flex flex-col gap-1.5 border-t border-border-subtle p-2', showOverlay && 'max-sm:hidden')}>
            {provesWin && !outcome && <p className={cn('px-1 text-[16px] leading-snug text-ink-700', (unaided || hint) && 'max-sm:hidden')}>{unaided ? t.trail.proofRule : t.trail.proofLost}</p>}
            {!outcome && confirmResign && (
              <div className="grid grid-cols-2 gap-1.5">
                <Button variant="danger" size="md" onClick={() => setResigned(true)}>
                  {m.resignConfirm}
                </Button>
                <Button variant="secondary" size="md" onClick={() => setConfirmResign(false)}>
                  {m.resignCancel}
                </Button>
              </div>
            )}
            {!outcome && !confirmResign && (
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-2">
                <Button
                  variant="secondary"
                  size="md"
                  className={move}
                  onClick={askHint}
                  disabled={phase !== 'player' || hint?.stage === 'thinking' || hint?.stage === 'move'}
                >
                  <Lightbulb className="h-5 w-5 shrink-0" aria-hidden />
                  <ActionLabel full={hint?.stage === 'piece' ? m.hintMove : m.hint} short={hint?.stage === 'piece' ? g.short.hintMove : m.hint} />
                </Button>
                <Button variant="secondary" size="md" className={move} onClick={undo} disabled={plies.length === 1}>
                  <Undo2 className="h-5 w-5 shrink-0" aria-hidden />
                  {m.undo}
                </Button>
                <Button variant="secondary" size="md" className={move} onClick={() => setConfirmResign(true)} disabled={plies.length === 1}>
                  <Flag className="h-5 w-5 shrink-0" aria-hidden />
                  {m.resign}
                </Button>
                <Button variant="secondary" size="md" className={move} onClick={restart} disabled={plies.length === 1}>
                  <RefreshCcw className="h-5 w-5 shrink-0" aria-hidden />
                  <ActionLabel full={g.newGame} short={g.short.newGame} />
                </Button>
              </div>
            )}
            {outcome && (
              <>
                {aidedWin && <p className="px-1 text-[16px] leading-snug text-ink-700">{t.trail.wonWithHelp}</p>}
                {trailGame === 'counted' && <TrailNextButton read={trailRead} size="md" className="w-full" />}
                {trailGame === 'unsaved' && (
                  <Link href={TRAIL_PATH} className={buttonClasses({ size: 'md', className: 'w-full' })}>
                    {t.trail.seeTrail}
                  </Link>
                )}
                {trailGame === 'not-counted' && <p className="px-1 text-[16px] leading-snug text-ink-700">{t.trail.gameNotCounted}</p>}
                {reviewOn && <ReviewFinish gameId={gameId} resendGame={resendGame} onDone={() => setViewed(null)} />}
                {/* One row on a phone, so the whole board stays in view. */}
                <div className="grid auto-cols-fr grid-flow-col gap-1.5 sm:grid-flow-row">
                  {!reviewOn && plies.length > 1 && (
                    <Button variant={trailGame === null ? 'primary' : 'secondary'} size="md" onClick={openReview} className="w-full max-sm:px-1">
                      {g.review}
                    </Button>
                  )}
                  <Button variant={trailGame === 'not-counted' ? 'primary' : 'secondary'} size="md" className={cn(action, 'max-sm:justify-center max-sm:px-1')} onClick={restart}>
                    <RefreshCcw className="h-5 w-5 shrink-0 max-sm:hidden" aria-hidden />
                    <ActionLabel full={g.newGame} short={g.short.newGame} />
                  </Button>
                  <Link href={changeOpponentHref} className={buttonClasses({ variant: 'secondary', size: 'md', className: cn(action, 'max-sm:justify-center max-sm:px-1') })}>
                    <Users className="h-5 w-5 shrink-0 max-sm:hidden" aria-hidden />
                    <ActionLabel full={g.changeOpponent} short={g.short.changeOpponent} />
                  </Link>
                </div>
              </>
            )}
          </div>

          {!outcome && (
            // On a touch screen the field stays out of sight until focused, as in the lessons.
            <div className="border-t border-border-subtle p-2 [@media(pointer:coarse)]:sr-only [@media(pointer:coarse)]:focus-within:not-sr-only">
              <TypedMoveForm fen={fen} enabled={phase === 'player'} onMove={play} />
            </div>
          )}
        </section>
      }
    />
  )
}

// The word of an action: a short one on a phone, where the four share a row.
function ActionLabel({ full, short }: { full: string; short: string }) {
  if (full === short) return full
  return (
    <>
      <span className="max-sm:hidden">{full}</span>
      <span className="sm:hidden" aria-hidden>
        {short}
      </span>
      <span className="sr-only sm:hidden">{full}</span>
    </>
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
    <form onSubmit={submit} className="flex flex-col gap-1">
      <label htmlFor="sparring-typed-move" className="sr-only">
        {k.field}
      </label>
      <div className="flex gap-1.5">
        <input
          id="sparring-typed-move"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={k.placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'sparring-typed-move-error' : undefined}
          className="min-w-0 flex-1 h-11 sm:h-[42px] rounded-[6px] bg-surface-card px-3 text-[16px] text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)]"
        />
        <Button type="submit" variant="secondary" size="md">
          {k.play}
        </Button>
      </div>
      {error && (
        <p id="sparring-typed-move-error" role="alert" className="text-[16px] text-danger-strong">
          {error}
        </p>
      )}
    </form>
  )
}
