import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { coachComment, coachLine, type CoachLine } from '@/lib/coach-message'
import { mainLine } from '@/lib/lesson-reader'
import { alongPath, arriveAt, deviationOf, findNode, firstChild, isAsking, isGuided, pathTo, previousStop, startOf, studentSide, type LessonStep } from '@/lib/lesson-steps'
import type { LessonRun } from '@/lib/lesson-run'
import { movesBehind, type LookBack } from '@/lib/look-back'
import { failedMoves } from '@/lib/memory-page'
import { newAttemptId, type CompletionFailure, type PendingReport } from '@/lib/pending-completion'
import {
  judgePracticeMove,
  lessonVerdict,
  PRACTICE_DETAIL_MAX_MOVES,
  PRACTICE_DETAIL_MAX_SECONDS,
  PRACTICE_SHOWN_MAX_PATHS,
  reviewQuality,
  studentMoveCount,
  studentMoveNumber,
  walkPath,
  type ExerciseCompletion,
  type MoveSummary,
  type PopularMistake,
  type PracticeDetail,
} from '@chess-openings/domain'
import { create } from 'zustand'

export type ExerciseMove = MoveSummary

// What a move that does not work leads to. While the page tells it the board shows it; once the student
// goes back to the position, only the sentence stays.
export interface Refutation {
  san: string
  fen: string
  squares: [Square, Square]
  // The other side's answer; null when the move ends the game (a stalemate).
  reply: { san: string; fen: string; squares: [Square, Square] } | null
  // The author's words on it, in the course's language.
  why: string | null
  // It gives little away: the course has a better move, and that is all there is to say.
  mild: boolean
}

// Ciclo de vida da sessão de treinamento. Estados são mutuamente exclusivos, então combinações inválidas não são representáveis. Não pode ter thinking e completed
export type GameStatus =
  | 'idle' // esperando o usuário pensar e jogar (na demonstração, o lance da seta)
  | 'error' // vez do usuário, a última tentativa de lance dele foi errada
  | 'thinking' // O lance do "bot" está em estado pensando - ta dando uma pausa curta no hook useOpponentReveal
  | 'waiting' //Lance correto jogado; Esperando para revelar o lance do "bot"
  | 'completed' // exercício completo

// 0: no hint · 1: the piece to move is marked · 2: the whole move is shown.
export type HintLevel = 0 | 1 | 2

// Recording a finished practice run on the server. Its own lifecycle, separate from `status`:
// the board is already `completed` while the result is saving, saved or failed.
export type CompletionStatus = 'idle' | 'saving' | 'saved' | 'failed'

// A position the student has not tried anything in yet.
const fresh = { hintLevel: 0, alsoInRow: 0, tried: [], refutation: null, found: false, lookingAt: null, back: null } satisfies Partial<GameState>

// How the course's data says the other side punishes a move, played out from the board, or why there is
// nothing left to play.
function refutationOf(played: { san: string; fen: string; from: Square; to: Square }, known: PopularMistake | undefined, mild: boolean): Refutation | null {
  const answer = known?.line[0] ? ChessWrapper.playMove(played.fen, known.line[0]) : null
  const why = known?.why ?? null
  if (!answer && !why) return null
  const reply = answer && { san: answer.moveDetails.san, fen: answer.newFen, squares: [answer.moveDetails.from, answer.moveDetails.to] as [Square, Square] }
  return { san: played.san, fen: played.fen, squares: [played.from, played.to], reply, why, mild }
}

export const isRefuted = (s: Pick<GameState, 'status' | 'refutation'>) => s.status === 'error' && s.refutation !== null

// The lesson standing at a move of the line: nothing of what was tried or said before stays.
const standing = (s: GameState, step: LessonStep, nodeId: string | null) => ({
  ...arriveAt(s, step, nodeId),
  fen: findNode(s.exerciseMoves, nodeId)?.fen ?? s.initialFen,
  comment: s.initialComment,
  moveComments: [],
  resumedAt: null,
  rewind: null,
  ...fresh,
})

const samePath = (a: readonly string[]) => (b: readonly string[]) => a.join(' ') === b.join(' ')

// Along the arrow, one move further. A reply followed to its end was shown.
function onward(s: GameState, nodeId: string) {
  const at = standing(s, s.step, nodeId)
  const path = s.step === 'branch' && at.status === 'completed' ? pathTo(s.exerciseMoves, nodeId) : null
  return path && !s.shown.some(samePath(path)) ? { ...at, shown: [...s.shown, path].slice(-PRACTICE_SHOWN_MAX_PATHS) } : at
}

// Another reply of the other side: the way through the lesson that has it, and how many moves of that
// way lead to it, itself included. On the way there may be replies the student has already seen.
export interface Deviation {
  path: string[]
  reply: number
}

// What a lesson may offer after its line: another reply, or a move to answer again.
export type Offer = Deviation | { ask: string }

const unseen = ({ deviation, shown }: Pick<GameState, 'deviation' | 'shown'>) => (deviation && !shown.some(samePath(deviation.path)) ? deviation : null)

// What there is to offer now: after the line along the arrow, the reply not seen yet; after memory,
// the first of the list its end drew up.
export const toOffer = (s: Pick<GameState, 'deviation' | 'shown' | 'todo'>): Offer | null => (s.todo ? (s.todo[0] ?? null) : unseen(s))

// At the end of the line from memory. Who skipped the arrow gets the question they missed and the
// reply they never saw; a review, only the reply, and only when the line came back well.
function offersAfter(s: GameState): Offer[] {
  if (!s.after) return []
  const reply = unseen(s)
  const missed = s.after === 'known' ? failedMoves(s.exerciseMoves, s).find((move) => move.fen in s.questions) : undefined
  const almost = s.after === 'review' && lessonVerdict({ quality: reviewQuality(s, studentMoveCount(s.exerciseMoves)), revealedMoves: s.revealedMoves }, { isTutorial: false }) === 'almost'
  return [...(missed ? [{ ask: missed.id }] : []), ...(reply && !almost ? [reply] : [])]
}

// After memory, with what is still to be offered: its page, or the lesson's end.
const afterMemory = (s: GameState, todo: Offer[]) => ({
  ...standing(s, todo.length > 0 ? 'offer' : 'recall', mainLine(s.exerciseMoves).at(-1)?.id ?? null),
  training: [],
  todo,
})

// Where another reply left in the middle had begun.
function branchStart({ exerciseMoves, deviation }: GameState, path: string[]): string | null {
  const offered = deviation && deviation.path.slice(0, path.length).join(' ') === path.join(' ') && path.length >= deviation.reply
  const reply = offered ? walkPath(exerciseMoves, path)[deviation.reply - 1] : deviationOf(exerciseMoves, path)
  return reply?.parentId ?? null
}

// One more entry of the run's detail; past the limit the list only stops growing.
const noted = <T>(list: T[], entry: T): T[] => (list.length < PRACTICE_DETAIL_MAX_MOVES ? [...list, entry] : list)

// Narração de um lance jogado: o comentário do coach ou um texto genérico. Ao concluir,
// o comentário do último lance ainda vence a mensagem de conclusão: num cartão de um lance
// só, ele é a explicação da resposta e não pode se perder.
function landingComment(status: GameStatus, node: ExerciseMove, fallback: CoachLine, doneCopy: CoachLine): CoachLine {
  const comment = coachComment(node)
  if (comment) return coachLine.text(comment)
  return status === 'completed' ? doneCopy : fallback
}

export interface SetupOptions {
  exerciseId?: string
  playerColor?: 'white' | 'black'
  // The landing blunder demo: the opponent's (bad) first move plays before the student's turn.
  autoPlayFirst?: boolean
  intro?: string | null
  step?: LessonStep
  // Half-moves from the start the student already practised in another lesson.
  knownMoves?: number
  // A lesson's own line: after two misses in a position its hint comes by itself, and so does the
  // arrow after two moves as good as the book's. Neither is recorded.
  coached?: boolean
  // The moves of the line the page asks for instead of showing, by the position they lead to, with the
  // author's text when there is a card about it.
  questions?: Record<string, string | null>
  card?: boolean
  // Played once: the line ends the lesson, and nothing is asked from memory.
  once?: boolean
  // The reply to offer after the line, and the ways already shown in this run.
  deviation?: Deviation | null
  shown?: string[][]
  after?: GameState['after']
}

export interface GameState {
  status: GameStatus
  // Which part of the lesson is on screen (see lesson-steps); everything but a lesson is `recall`.
  step: LessonStep
  // The last move of the start that plays by itself, or null: the line begins after it.
  startNodeId: string | null
  fen: string
  // What the coach says; the screen turns it into text in the right language and notation.
  comment: CoachLine
  // The coach's words on the student's last right move. The opponent's reply brings its own
  // comment (often the next instruction), and the screen shows these above it instead of
  // letting the reply wipe them out. On an alternative, its notice and then the book move's
  // comment. Empty before the first move and after a mistake, an illegal move or a hint.
  moveComments: CoachLine[]
  exerciseMoves: ExerciseMove[]
  currentNodeId: string | null
  playerColor: 'white' | 'black'
  initialFen: string
  initialComment: CoachLine
  exerciseId: string | null
  autoPlayFirst: boolean
  coached: boolean
  // An author's card, opened by itself: a position asked from memory that ends on its own page.
  card: boolean
  // See SetupOptions.
  once: boolean
  questions: Record<string, string | null>
  // The questions already behind the student, by the position their answer leads to.
  answered: string[]
  // The move on the board answered a question without the arrow.
  found: boolean
  // What was tried in this position and was not it.
  tried: string[]
  refutation: Refutation | null
  // The moves that got away still to be trained, the one on the board first; `trained`, the ones that were.
  training: string[]
  trained: string[]
  // The lesson's end was already on screen: coming back to it, nothing sounds or walks again.
  closed: boolean
  // A move of the line the board shows in place of where the run stands.
  lookingAt: string | null
  // The move already played the student went back to look at. The run waits, whatever its status.
  back: LookBack | null
  // Moves as good as the book's tried in a row in this position.
  alsoInRow: number
  // A card's question. Shown instead of the first move's comment, which on a card explains
  // the answer and would give it away.
  intro: string | null
  deviation: Deviation | null
  // Why the line was asked from memory without the arrow first, which decides what its end offers: the
  // student said they knew it, or it is its day. Null when nothing is offered.
  after: 'known' | 'review' | null
  // What is still to be offered after memory; null until its last move is recorded and read.
  todo: Offer[] | null
  // The other replies shown with the arrow in this run, kept with its result (see PracticeDetail).
  shown: string[][]
  // How many of them the server already has.
  reported: number
  // The line left for another reply, to come back to: in the middle of it, or once played from memory.
  // Null when memory comes next.
  aside: (Pick<GameState, 'exerciseMoves' | 'startNodeId' | 'currentNodeId'> & { step: 'play' | 'recall' }) | null
  // The pieces going back to where another reply begins: the positions still to pass and how many there were.
  rewind: { to: (string | null)[]; count: number } | null
  // The move a reload brought the student back to, until they go on; null when nothing was resumed.
  resumedAt: string | null
  // Moves in a row the demonstration played for the student ("Jogue por mim").
  streak: number
  // What the practice run cost; the domain turns these into the SM-2 quality and the XP.
  mistakes: number
  pieceHints: number
  revealedMoves: number
  // Which moves those were, and how long the run took. Only kept with the result (see
  // PracticeDetail). `seconds` is set when the run is first recorded, so a resend says the same.
  missed: NonNullable<PracticeDetail['missed']>
  helped: NonNullable<PracticeDetail['helped']>
  startedAt: number | null
  seconds: number | null
  // Student moves played right in a row (no mistake, no hint), and the longest such run. The
  // domain pays a small bonus for the best one; the screen shows the current one.
  combo: number
  bestCombo: number
  hintLevel: HintLevel
  // Filled once the server has recorded a finished practice run.
  completion: ExerciseCompletion | null
  completionStatus: CompletionStatus
  // Consecutive failed attempts to record the run, and why the last one failed.
  completionFailure: CompletionFailure | null
  // Names the finished run when it is first recorded; a resend reuses it so the server counts
  // the run once. A new run starts without one.
  attemptId: string | null
  setupExercise: (initialFen: string, movesTree: ExerciseMove[], options?: SetupOptions) => void
  restartExercise: () => void
  // `promotion`: the piece a typed move asks for; the board always promotes to a queen.
  handlePlayerMove: (orig: string, dest: string, promotion?: 'q' | 'r' | 'b' | 'n') => boolean
  // From an answer that does not work back to the position it was tried in.
  tryAgain: () => void
  requestHint: () => void
  playNextMove: () => void
  commitOpponentMove: () => void
  // Along the arrow only: back to the stop before, or to a move already played.
  playPreviousMove: () => void
  goBackTo: (nodeId: string) => void
  // Another reply of the other side, along the arrow; and from its end back to the line it left.
  openBranch: (path: string[], reply?: number) => void
  backToLine: () => void
  // The last move from memory has been seen: what comes after it. And the offer turned down.
  endLine: () => void
  declineOffer: () => void
  // After the end: the moves that got away, one by one. Nothing in it is recorded.
  train: () => void
  lookAt: (nodeId: string | null) => void
  // Opens, moves and (with null) closes the look at a move already played. Changes nothing else.
  lookBack: (back: LookBack | null) => void
  setCompletion: (completion: ExerciseCompletion) => void
  startSavingCompletion: () => void
  failCompletion: (reason: CompletionFailure['reason']) => void
  // The id of the finished run, created on the first call.
  claimAttemptId: () => string
  // A run left by a reload: back to the move it was at, with what it cost. A report that never
  // reached the server is a run at the end of its line.
  resumeRun: (run: PendingReport | LessonRun) => void
}

export const useGameStore = create<GameState>((set, get) => ({
  status: 'idle',
  step: 'recall',
  startNodeId: null,
  fen: ChessWrapper.STARTING_FEN,
  comment: coachLine.copy('yourTurn'),
  moveComments: [],
  exerciseMoves: [],
  currentNodeId: null,
  playerColor: 'white',
  initialFen: '',
  initialComment: coachLine.copy('yourTurn'),
  exerciseId: null,
  autoPlayFirst: false,
  coached: false,
  card: false,
  once: false,
  questions: {},
  answered: [],
  training: [],
  trained: [],
  closed: false,
  deviation: null,
  after: null,
  todo: null,
  shown: [],
  reported: 0,
  aside: null,
  rewind: null,
  ...fresh,
  intro: null,
  resumedAt: null,
  streak: 0,
  mistakes: 0,
  pieceHints: 0,
  revealedMoves: 0,
  missed: [],
  helped: [],
  startedAt: null,
  seconds: null,
  combo: 0,
  bestCombo: 0,
  completion: null,
  completionStatus: 'idle',
  completionFailure: null,
  attemptId: null,

  setupExercise: (initialFen, movesTree, options = {}) => {
    const { exerciseId, playerColor: forcedPlayerColor, autoPlayFirst = false, intro = null, step = 'recall', knownMoves = 0, coached = false, card = false, once = false, questions = {}, deviation = null, shown = [], after = null } = options
    const firstMove = firstChild(movesTree, null)
    const playerColor = forcedPlayerColor ?? studentSide(initialFen, movesTree)
    const initialComment = autoPlayFirst
      ? coachLine.copy('watchBlunder')
      : intro
        ? coachLine.text(intro)
        : coachLine.copy('yourTurn')

    const line = mainLine(movesTree)
    const startNodeId = startOf(line, knownMoves)
    const place = arriveAt({ exerciseMoves: movesTree, startNodeId }, step, step === 'play' || step === 'recall' ? startNodeId : null)

    set({
      // The lesson opens by its end; the rest starts where the student does.
      fen: (step === 'open' ? line[line.length - 1] : findNode(movesTree, place.currentNodeId))?.fen ?? initialFen,
      initialFen,
      initialComment,
      comment: initialComment,
      moveComments: [],
      exerciseMoves: movesTree,
      playerColor,
      startNodeId,
      ...place,
      // A line that opens with the opponent's move (a Black repertoire) starts with its reply.
      status: autoPlayFirst ? 'waiting' : firstMove ? place.status : 'idle',
      exerciseId: exerciseId ?? null,
      autoPlayFirst,
      coached,
      card,
      once,
      questions,
      answered: [],
      training: [],
      trained: [],
      closed: false,
      deviation,
      after,
      todo: null,
      shown,
      reported: 0,
      aside: null,
      rewind: null,
      ...fresh,
      intro,
      resumedAt: null,
      streak: 0,
      mistakes: 0,
      pieceHints: 0,
      revealedMoves: 0,
      missed: [],
      helped: [],
      startedAt: Date.now(),
      seconds: null,
      combo: 0,
      bestCombo: 0,
      completion: null,
      completionStatus: 'idle',
      completionFailure: null,
      attemptId: null,
    })
  },

  restartExercise: () => {
    const s = get()
    s.setupExercise(s.initialFen, s.exerciseMoves, {
      exerciseId: s.exerciseId ?? undefined,
      playerColor: s.playerColor,
      autoPlayFirst: s.autoPlayFirst,
      intro: s.intro,
      coached: s.coached,
      card: s.card,
      once: s.once,
      questions: s.questions,
      ...(s.step === 'recall' ? { step: 'recall' } : { step: 'play', deviation: s.deviation, shown: s.shown }),
      knownMoves: mainLine(s.exerciseMoves).findIndex((move) => move.id === s.startNodeId) + 1,
    })
  },

  handlePlayerMove: (orig, dest, promotion = 'q') => {
    const s = get()
    if (s.step === 'open' || s.step === 'known' || s.step === 'offer' || s.step === 'close' || s.back || isRefuted(s)) return false
    const result = ChessWrapper.playMove(s.fen, { from: orig, to: dest, promotion })
    if (!result) {
      set({ status: 'error', comment: coachLine.copy('illegalMove'), moveComments: [] })
      return false
    }

    const san = result.moveDetails.san
    const judged = judgePracticeMove(s.exerciseMoves, s.currentNodeId, san)
    const asking = isAsking(s)
    if (isGuided(s.step) && !asking) {
      if (judged.kind === 'line') set({ ...onward(s, judged.node.id), streak: 0 })
      // The arrow is showing the move: another one is answered, never counted.
      else set({ comment: judged.kind === 'miss' ? coachLine.copy('followArrow') : coachLine.move('alsoFollow', san, result.newFen) })
      return judged.kind === 'line'
    }

    // Only the line from memory is recorded: a question in the middle of it, or the training after, costs nothing.
    const counts = s.step === 'recall'
    const move = studentMoveNumber(s.exerciseMoves, s.currentNodeId)
    if (judged.kind === 'miss') {
      const { from, to } = result.moveDetails
      set({
        status: 'error',
        comment: coachLine.move('notTheory', san, result.newFen),
        moveComments: [],
        refutation: s.coached ? refutationOf({ san, fen: result.newFen, from, to }, judged.known, !!judged.known && !!firstChild(s.exerciseMoves, s.currentNodeId)?.alternatives?.slip?.includes(judged.known)) : null,
        tried: [...s.tried, san],
        alsoInRow: 0,
        hintLevel: s.coached && s.tried.length > 0 && s.hintLevel === 0 ? 1 : s.hintLevel,
        ...(counts && { mistakes: s.mistakes + 1, missed: noted(s.missed, { move, played: san }), combo: 0 }),
      })
      return false
    }

    if (judged.kind === 'also') {
      // As good as the book's move, so it costs nothing (the combo neither grows nor breaks),
      // but the student stays here until they find the one the course teaches.
      const alsoInRow = s.alsoInRow + 1
      set({
        status: 'idle',
        comment: coachLine.move('alsoServes', san, result.newFen),
        moveComments: [],
        refutation: null,
        alsoInRow,
        hintLevel: s.coached && alsoInRow > 1 ? 2 : s.hintLevel,
      })
      return false
    }

    // An alternative is a right move (no mistake, the combo grows), but the board goes on from
    // the book's move, the only one the lesson scripts the continuation for.
    const expected = judged.node
    if (!counts) {
      set({
        ...standing(s, s.step, expected.id),
        ...(judged.kind === 'alternative' && { comment: coachLine.move('alsoGood', expected.san, expected.fen) }),
        streak: 0,
        answered: [...s.answered, expected.fen],
        found: s.hintLevel < 2,
      })
      return true
    }

    const { status } = arriveAt(s, s.step, expected.id)
    const done = coachLine.copy('lessonCompleted')
    // A move found with a hint asked for is not the student's own: it neither grows nor restarts the combo.
    const combo = s.helped.some((h) => h.move === move) ? 0 : s.combo + 1
    const said = landingComment(status, expected, coachLine.move('goodMove', san, result.newFen), done)
    // Only the course's own words (and the alternative's notice) outlive the reply; a generic
    // "good move" would only crowd the screen and the closing.
    const notice = judged.kind === 'alternative' ? coachLine.move('alsoGood', expected.san, expected.fen) : null
    const moveComments = [notice, said.kind === 'text' ? said : null].filter((line): line is CoachLine => line !== null)
    set({
      // The board's own FEN for the line's move; the tree's for an alternative, which leaves the board.
      fen: judged.kind === 'alternative' ? expected.fen : result.newFen,
      currentNodeId: expected.id,
      status,
      combo,
      bestCombo: Math.max(s.bestCombo, combo),
      ...fresh,
      found: s.card && s.hintLevel < 2,
      comment: notice && !coachComment(expected) ? notice : said,
      moveComments,
    })
    return true
  },

  tryAgain: () => {
    if (isRefuted(get())) set({ status: 'idle' })
  },

  requestHint: () => {
    const s = get()
    const counts = s.step === 'recall'
    if (!(counts || isAsking(s)) || isRefuted(s) || (s.status !== 'idle' && s.status !== 'error')) return

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next || next.isOpponentResponse) return

    const move = studentMoveNumber(s.exerciseMoves, s.currentNodeId)
    if (s.hintLevel === 0) {
      set({
        hintLevel: 1,
        status: 'idle',
        comment: coachLine.copy('hintPiece'),
        moveComments: [],
        ...(counts && { pieceHints: s.pieceHints + 1, helped: noted(s.helped, { move, help: 'piece' }), combo: 0 }),
      })
    } else if (s.hintLevel === 1) {
      // Revealing the move replaces the piece hint that led to it, so it costs what a
      // revealed move costs, not both. A hint that came by itself had cost nothing.
      const asked = s.helped.some((h) => h.move === move)
      set({
        hintLevel: 2,
        status: 'idle',
        comment: coachLine.move('hintMove', next.san, next.fen),
        ...(counts && {
          pieceHints: asked ? s.pieceHints - 1 : s.pieceHints,
          revealedMoves: s.revealedMoves + 1,
          helped: asked ? s.helped.map((h) => (h.move === move ? { move, help: 'answer' } : h)) : noted(s.helped, { move, help: 'answer' }),
          combo: 0,
        }),
      })
    }
  },

  playNextMove: () => {
    const s = get()
    const offered = toOffer(s)
    if (s.step === 'offer' && offered) {
      if ('path' in offered) return s.openBranch(offered.path, offered.reply)
      return set({ ...standing(s, 'train', findNode(s.exerciseMoves, offered.ask)?.parentId ?? null), training: [offered.ask], todo: s.todo && s.todo.slice(1) })
    }
    if (s.step === 'play' && s.status === 'completed' && offered) return set(standing(s, 'offer', s.currentNodeId))
    if (s.step === 'play' && s.status === 'completed' && s.once) return set(standing(s, 'close', s.currentNodeId))
    if (s.status === 'completed') return
    if (s.rewind) return set(standing(s, 'branch', s.startNodeId))
    if (s.step === 'train' && s.status === 'waiting') {
      const [done, next, ...rest] = s.training
      const trained = [...s.trained, done]
      const { parentId } = findNode(s.exerciseMoves, next ?? null) ?? {}
      if (next && parentId !== undefined) return set({ ...standing(s, 'train', parentId), training: [next, ...rest], trained })
      return set({ ...afterMemory(s, s.todo ?? []), trained })
    }
    if (s.step === 'open') return set(standing(s, s.startNodeId ? 'known' : 'play', null))
    if (s.step === 'known') return set(standing(s, 'play', s.startNodeId))

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next) return

    // Com a seta, "próximo" não espera: traz a resposta que falta ou joga o lance da seta.
    if (isGuided(s.step) && !isAsking(s)) {
      set({ ...onward(s, next.id), streak: next.isOpponentResponse ? s.streak : s.streak + 1 })
      return
    }

    // The arrow is on the board and the student asked for the move to be played.
    if (s.hintLevel === 2 && !next.isOpponentResponse) {
      const move = ChessWrapper.playMove(s.fen, next.san)?.moveDetails
      if (move) s.handlePlayerMove(move.from, move.to, move.promotion as 'q' | 'r' | 'b' | 'n' | undefined)
      return
    }

    // Esperando o adversário: entra na fase "thinking". A resposta é aplicada pelo
    // commitOpponentMove() quando o atraso de "pensar" da UI termina. Na prática o aluno precisa
    // jogar (ou pedir dica).
    if (s.status === 'waiting' && next.isOpponentResponse) set({ status: 'thinking' })
  },

  commitOpponentMove: () => {
    const s = get()
    if (s.status !== 'thinking') return
    if (s.rewind && s.rewind.to.length > 0) {
      const [nodeId, ...to] = s.rewind.to
      return set({ currentNodeId: nodeId, fen: findNode(s.exerciseMoves, nodeId)?.fen ?? s.initialFen, rewind: to.length > 0 ? { ...s.rewind, to } : null })
    }

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next) return

    if (s.step !== 'recall') {
      set(onward(s, next.id))
      return
    }

    const { status } = arriveAt(s, s.step, next.id)
    set({
      ...fresh,
      fen: next.fen,
      currentNodeId: next.id,
      status,
      comment: landingComment(status, next, coachLine.move('opponentPlayed', next.san, next.fen), coachLine.copy('lessonCompleted')),
    })
  },

  playPreviousMove: () => {
    const s = get()
    // Going back mid-practice would let the student replay a move they got wrong for free.
    if (!isGuided(s.step) || s.rewind) return
    const stop = previousStop(s, s.currentNodeId)
    if (stop) set({ ...standing(s, s.step, stop.nodeId), streak: 0 })
  },

  goBackTo: (nodeId) => {
    const s = get()
    if (isGuided(s.step) && findNode(s.exerciseMoves, nodeId)) set({ ...standing(s, s.step, nodeId), streak: 0 })
  },

  openBranch: (sans, upTo) => {
    const s = get()
    const path = walkPath(s.exerciseMoves, sans)
    const stood: (string | null)[] = [s.currentNodeId]
    for (let node = findNode(s.exerciseMoves, s.currentNodeId); node; node = findNode(s.exerciseMoves, node.parentId)) stood.push(node.parentId)
    const parting = path.findIndex((move) => !stood.includes(move.id))
    const at = upTo === undefined ? parting : upTo - 1
    const reply = path[at]
    if (parting < 0 || !reply) return
    const exerciseMoves = alongPath(s.exerciseMoves, sans)
    // Back to where the two ways part, and on through the replies already seen.
    const back = [...stood.slice(1, stood.indexOf(path[parting].parentId) + 1), ...path.slice(parting, at).map((move) => move.id)]
    set({
      ...standing({ ...s, exerciseMoves }, 'branch', reply.parentId),
      exerciseMoves,
      startNodeId: reply.parentId,
      status: 'thinking',
      aside: s.step === 'offer' && !s.todo ? null : { step: s.todo ? 'recall' : 'play', exerciseMoves: s.exerciseMoves, startNodeId: s.startNodeId, currentNodeId: s.currentNodeId },
      todo: s.todo && s.todo.slice(1),
      streak: 0,
      // The board goes back move by move, so nobody loses the thread.
      ...(back.length > 0 && { currentNodeId: s.currentNodeId, fen: s.fen, rewind: { to: back, count: back.length } }),
    })
  },

  backToLine: () => {
    const s = get()
    if (!s.aside) return
    const { step, ...line } = s.aside
    set({ ...line, ...(step === 'recall' ? afterMemory({ ...s, ...line }, s.todo ?? []) : standing({ ...s, ...line }, step, line.currentNodeId)), aside: null })
  },

  endLine: () => {
    const s = get()
    if (s.step !== 'recall' || s.status !== 'completed' || s.todo) return
    const todo = offersAfter(s)
    set(todo.length > 0 ? afterMemory(s, todo) : { todo })
  },

  declineOffer: () => {
    const s = get()
    if (s.step === 'offer' && s.todo) set(afterMemory(s, s.todo.slice(1)))
  },

  train: () => {
    const s = get()
    const training = s.step === 'recall' && s.status === 'completed' ? failedMoves(s.exerciseMoves, s).filter((move) => !s.trained.includes(move.id)) : []
    if (training.length > 0) set({ ...standing(s, 'train', training[0].parentId), training: training.map((move) => move.id), closed: true })
  },

  lookAt: (nodeId) => set({ lookingAt: nodeId }),

  lookBack: (back) => {
    if (back && !movesBehind(get(), 'closing').some((move) => move.id === back.nodeId)) return
    set({ back })
  },

  // A run sent again only adds what was shown: what it was worth is the first answer.
  setCompletion: (completion) => set((s) => ({ completion: s.completion ?? completion, completionStatus: 'saved', completionFailure: null })),

  startSavingCompletion: () =>
    set((s) => ({
      completionStatus: 'saving',
      reported: s.shown.length,
      seconds: s.seconds ?? (s.startedAt === null ? null : Math.min(PRACTICE_DETAIL_MAX_SECONDS, Math.max(0, Math.round((Date.now() - s.startedAt) / 1000)))),
    })),

  failCompletion: (reason) =>
    set((s) => ({ completionStatus: 'failed', completionFailure: { reason, count: (s.completionFailure?.count ?? 0) + 1 } })),

  claimAttemptId: () => {
    const current = get().attemptId
    if (current) return current
    const attemptId = newAttemptId()
    set({ attemptId })
    return attemptId
  },

  resumeRun: (run) => {
    const s = get()
    const { path, mistakes, pieceHints, revealedMoves, bestCombo = 0, missed = [], helped = [], seconds = null, attemptId = null, shown = [] } = run
    // Only a run still going knows its clock and its hint; one played before the reload has its seconds.
    const { combo, hintLevel, startedAt, completion } = 'step' in run ? run : { combo: 0, hintLevel: 0 as const, startedAt: null, completion: null }
    // In the middle of another reply, the line is the one it opens.
    const branch = 'step' in run && run.step === 'branch' && path
      ? { step: 'branch' as const, exerciseMoves: alongPath(s.exerciseMoves, path), startNodeId: branchStart(s, path) }
      : null
    const walked = path && walkPath(s.exerciseMoves, path)
    const node = walked && walked.length === path.length ? walked[walked.length - 1] : mainLine(s.exerciseMoves).at(-1)
    const at = standing({ ...s, ...branch }, branch?.step ?? s.step, node?.id ?? null)
    const done = coachLine.copy('lessonCompleted')
    set({
      ...branch,
      ...at,
      // Back at the end, nothing is offered again.
      todo: at.step === 'recall' && at.status === 'completed' ? [] : null,
      after: ('after' in run && run.after) || s.after,
      shown,
      reported: completion ? shown.length : 0,
      comment: at.status === 'completed' && node ? landingComment('completed', node, done, done) : at.comment,
      resumedAt: at.currentNodeId === s.startNodeId ? null : at.currentNodeId,
      mistakes,
      pieceHints,
      revealedMoves,
      missed,
      helped,
      combo,
      bestCombo,
      hintLevel,
      tried: missed.filter((m) => m.move === studentMoveNumber(s.exerciseMoves, at.currentNodeId)).map((m) => m.played),
      startedAt,
      seconds,
      attemptId,
      completion,
      completionStatus: completion ? 'saved' : 'idle',
    })
  },
}))
