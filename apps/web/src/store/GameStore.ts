import { ChessWrapper } from '@/lib/chess'
import { coachComment, coachLine, type CoachLine } from '@/lib/coach-message'
import { mainLine } from '@/lib/lesson-reader'
import { arriveAt, findNode, firstChild, previousStop, startOf, studentSide, type LessonStep } from '@/lib/lesson-steps'
import type { LessonRun } from '@/lib/lesson-run'
import { newAttemptId, type CompletionFailure, type PendingReport } from '@/lib/pending-completion'
import {
  judgePracticeMove,
  PRACTICE_DETAIL_MAX_MOVES,
  PRACTICE_DETAIL_MAX_SECONDS,
  studentMoveNumber,
  walkPath,
  type ExerciseCompletion,
  type MoveSummary,
  type PracticeDetail,
} from '@chess-openings/domain'
import { create } from 'zustand'

export type ExerciseMove = MoveSummary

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

// The lesson standing at a move of the line: nothing of what was tried or said before stays.
const standing = (s: GameState, step: LessonStep, nodeId: string | null) => ({
  ...arriveAt(s, step, nodeId),
  fen: findNode(s.exerciseMoves, nodeId)?.fen ?? s.initialFen,
  comment: s.initialComment,
  moveComments: [],
  resumedAt: null,
})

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
  // Moves as good as the book's tried in a row in this position.
  alsoInRow: number
  // A card's question. Shown instead of the first move's comment, which on a card explains
  // the answer and would give it away.
  intro: string | null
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
  requestHint: () => void
  playNextMove: () => void
  commitOpponentMove: () => void
  // Along the arrow only: back to the stop before, or to a move already played.
  playPreviousMove: () => void
  goBackTo: (nodeId: string) => void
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
  alsoInRow: 0,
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
  hintLevel: 0,
  completion: null,
  completionStatus: 'idle',
  completionFailure: null,
  attemptId: null,

  setupExercise: (initialFen, movesTree, options = {}) => {
    const { exerciseId, playerColor: forcedPlayerColor, autoPlayFirst = false, intro = null, step = 'recall', knownMoves = 0, coached = false } = options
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
      alsoInRow: 0,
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
      hintLevel: 0,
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
      step: s.step === 'recall' ? 'recall' : 'play',
      knownMoves: mainLine(s.exerciseMoves).findIndex((move) => move.id === s.startNodeId) + 1,
    })
  },

  handlePlayerMove: (orig, dest, promotion = 'q') => {
    const s = get()
    if (s.step === 'open' || s.step === 'known') return false
    const result = ChessWrapper.playMove(s.fen, { from: orig, to: dest, promotion })
    if (!result) {
      set({ status: 'error', comment: coachLine.copy('illegalMove'), moveComments: [] })
      return false
    }

    const san = result.moveDetails.san
    const judged = judgePracticeMove(s.exerciseMoves, s.currentNodeId, san)
    if (s.step === 'play') {
      if (judged.kind === 'line') set({ ...standing(s, 'play', judged.node.id), streak: 0 })
      // The arrow is showing the move: another one is answered, never counted.
      else set({ comment: judged.kind === 'miss' ? coachLine.copy('followArrow') : coachLine.move('alsoFollow', san, result.newFen) })
      return judged.kind === 'line'
    }

    const move = studentMoveNumber(s.exerciseMoves, s.currentNodeId)
    if (judged.kind === 'miss') {
      const missedBefore = s.missed.some((m) => m.move === move)
      set({
        status: 'error',
        comment: coachLine.move('notTheory', san, result.newFen),
        moveComments: [],
        mistakes: s.mistakes + 1,
        missed: noted(s.missed, { move, played: san }),
        combo: 0,
        alsoInRow: 0,
        hintLevel: s.coached && missedBefore && s.hintLevel === 0 ? 1 : s.hintLevel,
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
        alsoInRow,
        hintLevel: s.coached && alsoInRow > 1 ? 2 : s.hintLevel,
      })
      return false
    }

    // An alternative is a right move (no mistake, the combo grows), but the board goes on from
    // the book's move, the only one the lesson scripts the continuation for.
    const expected = judged.node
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
      hintLevel: 0,
      alsoInRow: 0,
      comment: notice && !coachComment(expected) ? notice : said,
      moveComments,
    })
    return true
  },

  requestHint: () => {
    const s = get()
    if (s.step !== 'recall' || (s.status !== 'idle' && s.status !== 'error')) return

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next || next.isOpponentResponse) return

    const move = studentMoveNumber(s.exerciseMoves, s.currentNodeId)
    if (s.hintLevel === 0) {
      set({ hintLevel: 1, pieceHints: s.pieceHints + 1, helped: noted(s.helped, { move, help: 'piece' }), combo: 0, status: 'idle', comment: coachLine.copy('hintPiece'), moveComments: [] })
    } else if (s.hintLevel === 1) {
      // Revealing the move replaces the piece hint that led to it, so it costs what a
      // revealed move costs, not both. A hint that came by itself had cost nothing.
      const asked = s.helped.some((h) => h.move === move)
      set({
        hintLevel: 2,
        pieceHints: asked ? s.pieceHints - 1 : s.pieceHints,
        revealedMoves: s.revealedMoves + 1,
        helped: asked ? s.helped.map((h) => (h.move === move ? { move, help: 'answer' } : h)) : noted(s.helped, { move, help: 'answer' }),
        combo: 0,
        status: 'idle',
        comment: coachLine.move('hintMove', next.san, next.fen),
      })
    }
  },

  playNextMove: () => {
    const s = get()
    if (s.status === 'completed') return
    if (s.step === 'open') return set(standing(s, s.startNodeId ? 'known' : 'play', null))
    if (s.step === 'known') return set(standing(s, 'play', s.startNodeId))

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next) return

    // Com a seta, "próximo" não espera: traz a resposta que falta ou joga o lance da seta.
    if (s.step === 'play') {
      set({ ...standing(s, 'play', next.id), streak: next.isOpponentResponse ? s.streak : s.streak + 1 })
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

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next) return

    if (s.step !== 'recall') {
      set(standing(s, s.step, next.id))
      return
    }

    const { status } = arriveAt(s, s.step, next.id)
    set({
      fen: next.fen,
      currentNodeId: next.id,
      status,
      comment: landingComment(status, next, coachLine.move('opponentPlayed', next.san, next.fen), coachLine.copy('lessonCompleted')),
    })
  },

  playPreviousMove: () => {
    const s = get()
    // Going back mid-practice would let the student replay a move they got wrong for free.
    if (s.step !== 'play') return
    const stop = previousStop(s, s.currentNodeId)
    if (stop) set({ ...standing(s, 'play', stop.nodeId), streak: 0 })
  },

  goBackTo: (nodeId) => {
    const s = get()
    if (s.step === 'play' && findNode(s.exerciseMoves, nodeId)) set({ ...standing(s, 'play', nodeId), streak: 0 })
  },

  setCompletion: (completion) => set({ completion, completionStatus: 'saved', completionFailure: null }),

  startSavingCompletion: () =>
    set((s) => ({
      completionStatus: 'saving',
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
    const { path, mistakes, pieceHints, revealedMoves, bestCombo = 0, missed = [], helped = [], seconds = null, attemptId = null } = run
    // Only a run still going knows its clock and its hint; one played before the reload has its seconds.
    const { combo, hintLevel, startedAt, completion } = 'step' in run ? run : { combo: 0, hintLevel: 0 as const, startedAt: null, completion: null }
    const walked = path && walkPath(s.exerciseMoves, path)
    const node = walked && walked.length === path.length ? walked[walked.length - 1] : mainLine(s.exerciseMoves).at(-1)
    const at = standing(s, s.step, node?.id ?? null)
    const done = coachLine.copy('lessonCompleted')
    set({
      ...at,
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
      startedAt,
      seconds,
      attemptId,
      completion,
      completionStatus: completion ? 'saved' : 'idle',
    })
  },
}))
