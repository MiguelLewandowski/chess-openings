'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Chess } from 'chess.js'
import { ArrowLeft, Flag, Lightbulb, RefreshCcw, Scale, Undo2, Users } from 'lucide-react'
import { LIGHT_BENTO, gameWarnings, isUnaidedGame, ladderChange, reachedMoveLimit, warnsOfStalemate, type LadderPlace, type SparringReward, type TrailProgress } from '@chess-openings/domain'
import { TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { TRAIL_PATH } from '@/lib/trail'
import { Button, buttonClasses } from '@/components/ui'
import type { Drawing } from '@/lib/board/drawing'
import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { endDrawings } from '@/lib/game-end'
import { material, stepView } from '@/lib/game-panel'
import { planNow } from '@/lib/game-plan'
import { givesStalemate, losingSquares, warningNow } from '@/lib/game-warnings'
import { countWinWithoutStalemate, useWarningChoice, winsWithoutStalemate } from '@/lib/game-warnings-preference'
import { chooseOpponentHref, placeHref } from '@/lib/ladder'
import { NO_HELP, gameReport, plyAfter, redoFrom, sideToMove, sparringOutcome, type GameHelpCount, type Ply, type SparringColor, type SparringOutcome, type SparringReport, type PlayBackLink } from '@/lib/sparring'
import { browserSessionStorage } from '@/lib/pending-completion'
import { answerOr } from '@/lib/server-action'
import { readSavedGame, saveGame, type SavedGame } from '@/lib/saved-game'
import { botReply } from '@/lib/bot-reply'
import { botLevel, needsNetwork, type GameLevelKey } from '@/lib/sparring-bot'
import { uciToSan } from '@/lib/sparring-review'
import { parseTypedMove } from '@/lib/typed-move'
import { MaiaPlayer } from '@/lib/maia-player'
import { StockfishEngine } from '@/lib/stockfish'
import { useEngineEvaluation } from '@/hooks/useEngineEvaluation'
import { useMoveSounds } from '@/hooks/useMoveSounds'
import { sounds } from '@/lib/sound'
import { sparringEndSound } from '@/lib/sound-cues'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { recordSparringGameAction, type SparringActionResult } from '@/app/actions/sparring.actions'
import { NotationToggle } from './NotationToggle'
import { ChessBoard } from './board/ChessBoard'
import { NO_ANSWER, ReviewComment, ReviewFinish, useMomentArrows, useSparringReview } from './SparringReview'
import { BoardColumn, GameBoardFrame, GameEvalBar, PlayScreen, PlayerBar } from './GameScreen'
import { GameMoveList, GameNav } from './GameMoves'
import { GameEnd, endWords, useBoardLessons, useEngineLessons, type TrailGame } from './GameEnd'
import { GamePlan } from './GamePlan'
import { LadderSheet } from './LadderSheet'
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

// 'e2e4' as an arrow, 'e2' as a circle.
const uciDrawing = (uci: string, ink: Drawing['ink']): Drawing => ({
  from: uci.slice(0, 2) as Square,
  to: (uci.slice(2, 4) || undefined) as Square | undefined,
  ink,
})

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
  level: GameLevelKey
  // The lesson the game came from, stored with it.
  lessonId: string | null
  // The page's way out: the lesson it came from, or the openings.
  back: PlayBackLink
  lessonTitle: string | null
  // The next moves of the line the game started from (see lib/game-plan).
  plan?: string[]
  guest: boolean
  userName: string | null
  // Opened as a step of the beginner trail: the trail as the page opened, so the end of a game
  // that counts leads straight to the next step.
  trail?: TrailProgress | null
  // A game of the ladder (see LadderGame): it opens on a page that says what the wins bring, and its
  // end leads to the rung the student is on.
  ladder?: { place: LadderPlace; onAgain: (place: LadderPlace) => void; isFirst: boolean }
}

const NO_PLAN: string[] = []

const nothingToWatch = () => () => {}

// The server cannot see the tab, so the page arrives with a new game and a kept one takes its place
// right after. Read while this first renders, before the new game writes over it.
export default function SparringBoard(props: SparringBoardProps) {
  const [kept] = useState(() => {
    const game = readSavedGame(browserSessionStorage(), props.address)
    // On the ladder a game already counted is behind: the page opens on the next one.
    return props.ladder && game?.reward ? null : game
  })
  const saved = useSyncExternalStore(nothingToWatch, () => kept, () => null)
  return <SparringGame key={saved ? 'kept' : 'new'} saved={saved} standsIn={saved !== kept} {...props} />
}

function SparringGame({ address, startFen, player, level: levelKey, lessonId, back, lessonTitle, plan = NO_PLAN, guest, userName, trail, ladder, saved, standsIn }: SparringBoardProps & { saved: SavedGame | null; standsIn: boolean }) {
  const [plies, setPlies] = useState<Ply[]>(saved?.plies ?? [{ fen: startFen, san: null, uci: null, lastMove: null }])
  const [resigned, setResigned] = useState(saved?.resigned ?? false)
  const [help, setHelp] = useState<GameHelpCount>(saved?.help ?? NO_HELP)
  const [evalOn, setEvalOn] = useState(false)
  const [confirmResign, setConfirmResign] = useState(false)
  const [hint, setHint] = useState<Hint | null>(null)
  const [gameId, setGameId] = useState(() => saved?.gameId ?? newGameId())
  const [reward, setReward] = useState<SparringReward | 'failed' | null>(saved?.reward ?? null)
  const [reviewOn, setReviewOn] = useState(false)
  // A ladder game waits on its opening page until the button, or the first move on the board.
  const [started, setStarted] = useState(!ladder || (saved !== null && (saved.plies.length > 1 || saved.plies[0].fen !== startFen)))
  // The ply looked at, or null for the live position.
  const [viewed, setViewed] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')
  // The move that would end in stalemate, given back once; made again, it stands.
  const [givenBack, setGivenBack] = useState<{ gameId: string; fen: string; uci: string } | null>(null)
  const [lifted, setLifted] = useState<Square | null>(null)
  const engineRef = useRef<StockfishEngine | null>(null)
  const networkRef = useRef<MaiaPlayer | null>(null)
  const recordedRef = useRef<string | null>(saved?.reward ? saved.gameId : null)
  // The last game sent, to send it again when its review finds the API never got it.
  const reportRef = useRef<SparringReport | null>(null)
  const router = useRouter()
  const { t, locale } = useI18n()
  const m = t.chess.sparring
  const g = m.game
  const level = botLevel(levelKey)
  const fromLesson = lessonId !== null
  const withNetwork = needsNetwork(level, fromLesson)
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)

  const last = plies.length - 1
  const viewedPly = viewed ?? last
  const fen = plies[last].fen
  const studentMoves = plies.filter((ply, i) => i > 0 && sideToMove(plies[i - 1].fen) === player).length
  const boardOutcome: SparringOutcome | null =
    sparringOutcome(plies.map((p) => p.fen), player) ?? (reachedMoveLimit(plies[0].fen, studentMoves) ? { result: 'draw', reason: 'move-limit' } : null)
  const outcome: SparringOutcome | null = boardOutcome ?? (resigned ? { result: 'loss', reason: 'resigned' } : null)
  // A game that was already over when the page opened (a reload) does not take the focus.
  const [openedOver] = useState(outcome ? gameId : null)
  const phase: Phase = outcome ? 'over' : sideToMove(fen) === player ? 'player' : 'engine'
  // Warm for the opponent's first move. A page opened on a finished game downloads neither until
  // something asks for them, and nor does the new game that stands in for a kept one.
  const getEngine = useCallback(() => (engineRef.current ??= new StockfishEngine()), [])
  const getNetwork = useCallback(() => (networkRef.current ??= new MaiaPlayer()), [])
  useEffect(() => {
    if (!openedOver && !standsIn) {
      getEngine()
      if (withNetwork) getNetwork()
    }
    return () => {
      engineRef.current?.terminate()
      networkRef.current?.terminate()
      engineRef.current = null
      networkRef.current = null
    }
  }, [withNetwork, openedOver, standsIn, getEngine, getNetwork])

  // The lesson of the game, at once, by plain rules. The engine reads a game that was not won only
  // when they find nothing, and any game whose moves the student opens.
  const { found, praise } = useBoardLessons(plies, player, outcome?.result ?? null, outcome?.reason ?? null)
  const asksEngine = outcome !== null && outcome.result !== 'win' && found.length === 0
  const reading = useSparringReview({ plies, player, getEngine, enabled: outcome !== null && (reviewOn || asksEngine) })
  const read = useEngineLessons(asksEngine ? reading : null, plies)
  const review = reviewOn ? reading : null
  // On a costly move of the review, the board shows the position before it, with both arrows.
  const focus = useMomentArrows(review, viewedPly)
  const shownIndex = focus ? focus.index : viewedPly
  const shownFen = plies[shownIndex].fen
  // The bar gives every mistake away as it happens: off until asked for, and not offered in a game
  // of the trail, which proves what the student does alone. The review of a finished game has it.
  const showEval = evalOn || reviewOn
  // A second engine, at full strength, for the bar: the opponent's only lists candidates.
  const evaluation = useEngineEvaluation(shownFen, { enabled: showEval, depth: SPARRING_EVAL_DEPTH })
  const balance = material(shownFen, plies[0].fen)
  const botColor: SparringColor = player === 'white' ? 'black' : 'white'
  useMoveSounds(shownFen, player)
  const marked = new Set(review?.stage === 'ready' ? review.byPly.keys() : [])

  const play = useCallback((uci: string) => {
    setPlies((prev) => {
      const next = plyAfter(prev[prev.length - 1].fen, uci)
      return next ? [...prev, next] : prev
    })
    setStarted(true)
    setHint(null)
    setViewed(null)
  }, [])

  const history = ladder?.place ?? null
  const warningChoice = useWarningChoice()
  const told = gameWarnings(history, warningChoice)
  const warnsStalemate = () => warnsOfStalemate(history, warningChoice, winsWithoutStalemate())
  const isBack = givenBack?.gameId === gameId && givenBack.fen === fen
  const playByHand = (uci: string) => {
    if (!(isBack && givenBack.uci === uci) && givesStalemate(fen, uci) && warnsStalemate()) return setGivenBack({ gameId, fen, uci })
    play(uci)
  }

  // Looking at the last move is the live position.
  const view = useCallback((ply: number) => setViewed(ply >= last ? null : ply), [last])

  // The board shows the live game or the move looked at; on a costly move of the review, the
  // position before it with the move played (red) and the better one (green).
  const live = viewed === null && !focus
  const mayMove = live && phase === 'player'
  // Only legal destinations; promotion is always to a queen, like in the lessons.
  const moves = useMemo(() => (mayMove ? ChessWrapper.getLegalMovesMap(shownFen) : undefined), [mayMove, shownFen])
  const inCheck = useMemo(() => new Chess(shownFen).inCheck(), [shownFen])
  // One sentence at a time, on the student's turn: the move just given back, a mate, a piece in danger.
  const warning = started && live && phase === 'player' && !hint && !isBack ? warningNow(plies, player, told) : null
  const warningText = isBack && live ? m.warnings.stalemate : warning && (warning.kind === 'mate' ? m.warnings.mate : m.warnings.danger[warning.piece])
  const losing = useMemo(() => (lifted && moves && told.danger?.pointed ? losingSquares(shownFen, lifted, moves.get(lifted) ?? []) : []), [lifted, moves, told.danger?.pointed, shownFen])
  const pointed: Drawing[] = [
    ...(warning?.pointed ? [{ from: warning.square, ink: warning.kind === 'mate' ? 'green' : 'red' } as const] : []),
    ...losing.map((from) => ({ from, ink: 'red' }) as const),
  ]
  const drawings = focus
    ? [uciDrawing(focus.played, 'red'), uciDrawing(focus.best, 'green')]
    : live && hint && hint.stage !== 'thinking'
      ? [uciDrawing(hint.stage === 'piece' ? hint.move.slice(0, 2) : hint.move, 'green')]
      : live && outcome
        ? endDrawings(shownFen, player)
        : pointed

  // The bot's move (see botReply).
  useEffect(() => {
    if (phase !== 'engine' || standsIn) return
    let current = true
    const started = Date.now()
    const reply = async () => {
      const fens = plies.map((p) => p.fen)
      const move = await botReply({
        fens,
        level,
        fromLesson,
        random: Math.random,
        network: async (temperature) => getNetwork().move(fens, temperature, Math.random),
        candidates: async (search) => (current && (await getEngine().candidates(fen, search))) || null,
      })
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
  }, [phase, fen, plies, level, fromLesson, play, locale, m.opponentMoved, standsIn, getEngine, getNetwork])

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

  const wonAlone = outcome?.result === 'win' && givenBack?.gameId !== gameId
  useEffect(() => {
    if (!endReason || recordedRef.current === gameId) return
    recordedRef.current = gameId
    if (wonAlone) countWinWithoutStalemate()
    const report = gameReport({ gameId, plies, player, resigned: endReason === 'resigned', level: levelKey, help, lessonId })
    reportRef.current = report
    void answerOr(recordSparringGameAction(report), NO_ANSWER).then((result) => {
      // A late answer belongs to its own game, not to the next one already on the board.
      if (reportRef.current !== report) return
      setReward(result.status === 'ok' ? result.reward : result.status === 'signed-out' ? null : 'failed')
    })
  }, [endReason, wonAlone, gameId, plies, player, levelKey, help, lessonId])

  useEffect(() => {
    saveGame(browserSessionStorage(), address, { gameId, plies, resigned, help, reward: reward === 'failed' ? null : reward })
  }, [address, gameId, plies, resigned, help, reward])

  // Only a whole game from the start counts for the trail (the API says which): then the trail
  // is read again to name the next step; otherwise the end says why it did not count.
  const trailGame: TrailGame = !onTrail || reward === null ? null : reward === 'failed' ? 'unsaved' : reward.countsForTrail ? 'counted' : 'not-counted'
  useEffect(() => {
    if (trailGame === 'counted') void readTrail()
  }, [trailGame, readTrail])

  // The arrow keys move through the game anywhere on the page, as on Lichess.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target)) return
      const next = stepView(event.key, viewedPly, last)
      if (next === null) return
      event.preventDefault()
      view(next)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [viewedPly, last, view])

  const resendGame = useCallback(async (): Promise<SparringActionResult> => {
    const report = reportRef.current
    if (!report) return NO_ANSWER
    const result = await answerOr(recordSparringGameAction(report), NO_ANSWER)
    if (result.status === 'ok' && reportRef.current === report) setReward(result.reward)
    return result
  }, [])

  const askHint = async () => {
    if (phase !== 'player') return
    setViewed(null)
    if (hint && hint.stage === 'piece') {
      setHint({ stage: 'move', move: hint.move })
      const san = uciToSan(fen, hint.move)
      if (san) setAnnouncement(format(m.hintBest, { move: sanToWords(sanToLanguage(san, locale), locale) }))
      return
    }
    setHint({ stage: 'thinking' })
    const analysis = await getEngine().analyzeWithMove(fen, { depth: HINT_DEPTH })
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
    setAnnouncement('')
    setReward(null)
    reportRef.current = null
    setReviewOn(false)
    setViewed(null)
    setGameId(newGameId())
    setHelp({ ...NO_HELP, evalShown: evalOn })
  }

  const toggleEval = () => {
    setEvalOn(!evalOn)
    if (!outcome) setHelp((h) => ({ ...h, evalShown: true }))
  }

  const restart = () => startNewGame([{ fen: startFen, san: null, uci: null, lastMove: null }])
  // The rung moved with this game, or only the wins still missing did.
  const standing = reward !== null && reward !== 'failed' ? (reward.ladder ?? null) : null
  const change = standing && ladderChange({ startFen: plies[0].fen, level: levelKey, fromLesson }, standing)
  const playAgain = () => {
    if (ladder) return ladder.onAgain(standing && (change || standing.place.key === ladder.place.key) ? standing.place : ladder.place)
    if (standing && change && !fromLesson) return router.push(placeHref(standing.place, player, back))
    restart()
  }
  // "Redo from this move": a new game from the position before the mistake. It is reported from
  // there, with only the moves played since (see gameReport).
  const redo = (index: number) => {
    startNewGame(redoFrom(plies, index))
    setAnnouncement(format(t.gameEnd.backAt, { number: plies[index].fen.split(' ')[5] }))
  }

  const changeOpponentHref = chooseOpponentHref(level.key, back)
  const backLabel = back.target === 'lesson' ? m.backToLesson : back.target === 'course' ? m.backToCourse : back.target === 'trail' ? t.trail.backToTrail : m.backToOpenings
  const firstWin = ladder?.place.rung === 0 && !ladder.place.hasWon && plies[0].fen === startFen && isUnaidedGame(help)
  const words = outcome && endWords(t, outcome, levelKey, firstWin)
  // One region says it all, once: the opponent's last move, then how the game ended.
  const botMovedLast = !resigned && sideToMove(fen) === player
  const spoken = (words ? [botMovedLast && announcement, words.title, words.why] : [!isBack && announcement, warningText]).filter(Boolean).join(' ')
  const hintText = hint?.stage === 'thinking' ? m.hintThinking : hint?.stage === 'piece' ? m.hintPiece : null
  const hintSan = hint?.stage === 'move' ? uciToSan(fen, hint.move) : null
  // The rule of the proof, said while it can still be kept; the first game of all has none (any
  // result counts), so it is left out until that step is done.
  const provesWin = onTrail && !ladder && (trail?.phases.some((phase) => phase.steps.some((step) => step.key === 'first-game' && step.done)) ?? false)
  const unaided = isUnaidedGame(help)
  // On a phone the rule takes the place of the empty move list; once the game is on, only its loss is said.
  const ruleFirst = provesWin && unaided && plies.length === 1
  const planned = planNow(plan, plies, player)
  const planOnPhone = planned.onPhone && !outcome && !warningText && !ruleFirst
  const aidedWin = trailGame === 'counted' && !ladder && outcome?.result === 'win' && !unaided
  const showComment = review !== null || hintText !== null || hintSan !== null
  // The sentence of a warning has its place kept in the panel for the whole game, and on a phone it
  // takes the line of the moves: nothing moves when it comes or goes.
  const keepsLine = !outcome && !showComment && (told.mate !== null || told.danger !== null || isBack)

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
      spoken={spoken}
      board={
        <BoardColumn
          over={!started || (outcome !== null && !reviewOn)}
          top={
            <PlayerBar
              name={level.name}
              rating={levelKey === LIGHT_BENTO ? undefined : level.rating}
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
            <ChessBoard
              fen={shownFen}
              side={player}
              moves={moves}
              onMove={(from, to) => playByHand(`${from}${to}`)}
              onPick={setLifted}
              lastMove={plies[shownIndex].lastMove as [Square, Square] | null}
              check={inCheck}
              drawings={drawings}
              drawable
            />
          </GameBoardFrame>
        </BoardColumn>
      }
      panel={
        ladder && !started ? (
          <LadderSheet
            place={ladder.place}
            back={{ href: back.href, label: backLabel }}
            otherHref={changeOpponentHref}
            takeFocus={!ladder.isFirst}
            onPlay={() => {
              setStarted(true)
              setAnnouncement(m.yourTurn)
            }}
          />
        ) : outcome && words && !reviewOn ? (
          <GameEnd
            key={gameId}
            words={words}
            outcome={outcome}
            lessons={asksEngine ? read : found}
            praise={praise}
            reward={reward}
            trailGame={trailGame}
            onTrail={onTrail}
            ladder={ladder ? { withHelp: outcome.result === 'win' && !unaided && !change } : null}
            change={standing && change ? { from: standing.from, place: standing.place } : null}
            trailRead={trailRead}
            aidedWin={aidedWin}
            back={{ href: back.href, label: backLabel, lesson: back.target === 'lesson' || back.target === 'course' }}
            changeOpponentHref={changeOpponentHref}
            takeFocus={gameId !== openedOver}
            onRedo={redo}
            onRestart={playAgain}
            onWhole={() => setReviewOn(true)}
            onRetrySave={resendGame}
          />
        ) : (
          <section aria-label={t.openings.play.title} className="flex h-full flex-col rounded-[10px] bg-surface-card ring-1 ring-border-subtle overflow-hidden">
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

            {plan.length > 0 && !outcome && <GamePlan steps={planned.steps} className="border-b border-border-subtle px-3 py-2 text-[17px] leading-snug max-sm:hidden" />}

            <div className="min-h-0 lg:flex-1 max-sm:flex max-sm:min-h-[50px] max-sm:items-center max-sm:pr-1">
              <Link
                href={back.href}
                aria-label={backLabel}
                title={backLabel}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] text-ink-600 hover:text-ink-900 sm:hidden"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </Link>
              {warningText && <p className="flex-1 font-display text-[18px] leading-[21px] text-ink-900 sm:hidden">{warningText}</p>}
              {ruleFirst && <p className="flex-1 py-1.5 text-[16px] leading-snug text-ink-700 sm:hidden">{t.trail.proofRule}</p>}
              {planOnPhone && <GamePlan steps={planned.steps} className="flex-1 py-1 text-[16px] leading-[19px] sm:hidden" />}
              <div className={cn('min-h-0 min-w-0 flex-1 lg:h-full', (ruleFirst || warningText || planOnPhone) && 'max-sm:hidden')}>
                <GameMoveList
                  sans={plies.slice(1).map((p) => p.san ?? '')}
                  startFen={plies[0].fen}
                  viewed={viewedPly}
                  marked={marked}
                  result={words?.title ?? null}
                  onView={view}
                />
              </div>
              {/* The plan needs the width: two lines of it take no more height than the moves. */}
              {!planOnPhone && <div className="flex shrink-0 sm:hidden">{toggles}</div>}
            </div>

            {keepsLine && <p className="min-h-20 px-3 py-2 font-display text-[21px] leading-8 text-ink-900 text-balance max-sm:hidden">{warningText}</p>}

            {showComment && (
              <div className="lg:max-h-[45%] overflow-y-auto border-t border-border-subtle px-3 py-2.5">
                {review ? (
                  <ReviewComment review={review} viewed={viewedPly} onRedo={redo} />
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

            <div className="flex flex-col gap-1.5 border-t border-border-subtle p-2">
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
                  {trailGame === 'not-counted' && !(ladder && outcome.result !== 'win') && <p className="px-1 text-[16px] leading-snug text-ink-700">{t.trail.gameNotCounted}</p>}
                  <ReviewFinish gameId={gameId} resendGame={resendGame} onDone={() => setViewed(null)} />
                  {/* One row on a phone, so the whole board stays in view. */}
                  <div className="grid auto-cols-fr grid-flow-col gap-1.5 sm:grid-flow-row">
                    <Button variant={trailGame === 'not-counted' ? 'primary' : 'secondary'} size="md" className={cn(action, 'max-sm:justify-center max-sm:px-1')} onClick={playAgain}>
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
                <TypedMoveForm fen={fen} enabled={phase === 'player'} onMove={playByHand} />
              </div>
            )}
          </section>
        )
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
          className="min-w-0 flex-1 h-11 sm:h-[42px] rounded-[6px] bg-surface-card px-3 text-[16px] text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] outline-none! focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)]"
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
