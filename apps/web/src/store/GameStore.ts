import { ChessWrapper } from '@/lib/chess'
import { coachComment, coachLine, type CoachLine } from '@/lib/coach-message'
import { newAttemptId, type CompletionFailure } from '@/lib/pending-completion'
import {
  judgePracticeMove,
  PRACTICE_DETAIL_MAX_MOVES,
  PRACTICE_DETAIL_MAX_SECONDS,
  studentMoveNumber,
  type ExerciseCompletion,
  type MoveSummary,
  type PracticeAttempt,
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

// watch: the student plays the line along the arrow, one half-move and one sentence at a time.
// practice: the student plays their moves from memory, the opponent replies on its own.
export type SessionMode = 'watch' | 'practice'

// 0: no hint · 1: the piece to move is marked · 2: the whole move is shown.
export type HintLevel = 0 | 1 | 2

// Recording a finished practice run on the server. Its own lifecycle, separate from `status`:
// the board is already `completed` while the result is saving, saved or failed.
export type CompletionStatus = 'idle' | 'saving' | 'saved' | 'failed'

const firstChild = (moves: ExerciseMove[], parentId: string | null) =>
  moves.find((m) => m.parentId === parentId)

const findNode = (moves: ExerciseMove[], id: string | null) =>
  moves.find((m) => m.id === id)

// Status quando o tabuleiro chega em `nodeId` e o controle volta para o jogador. O adversário
// responde sozinho; na demonstração, só depois que o aluno leu o que se disse do próprio lance.
function nextStatus(moves: ExerciseMove[], nodeId: string | null, mode: SessionMode): GameStatus {
  const next = firstChild(moves, nodeId)
  if (!next) return 'completed'
  if (!next.isOpponentResponse) return 'idle'
  const landed = findNode(moves, nodeId)
  return mode === 'watch' && landed && coachComment(landed) ? 'waiting' : 'thinking'
}

// Where "back" leads in the demonstration, or null at its first stop. Where the reply comes by
// itself there is nothing to read, so it is not a stop.
export function previousStop(moves: ExerciseMove[], nodeId: string | null): { nodeId: string | null } | null {
  let at = findNode(moves, nodeId)
  while (at) {
    if (nextStatus(moves, at.parentId, 'watch') !== 'thinking') return { nodeId: at.parentId }
    at = findNode(moves, at.parentId)
  }
  return null
}

// The demonstration standing at a node: nothing of what was tried or said before stays.
const standing = (s: GameState, node: ExerciseMove | undefined) => ({
  fen: node?.fen ?? s.initialFen,
  currentNodeId: node?.id ?? null,
  status: nextStatus(s.exerciseMoves, node?.id ?? null, 'watch'),
  comment: s.initialComment,
  moveComments: [],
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
  mode?: SessionMode
}

interface GameState {
  status: GameStatus
  mode: SessionMode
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
  // A card's question. Shown instead of the first move's comment, which on a card explains
  // the answer and would give it away.
  intro: string | null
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
  // Demonstration only: back to the stop before, or to a move already played.
  playPreviousMove: () => void
  goBackTo: (nodeId: string) => void
  setCompletion: (completion: ExerciseCompletion) => void
  startSavingCompletion: () => void
  failCompletion: (reason: CompletionFailure['reason']) => void
  // The id of the finished run, created on the first call.
  claimAttemptId: () => string
  // A finished run whose result never reached the server (the page was reloaded): back to the
  // end of the line with what it cost, so the result is recorded without playing it again.
  restoreFinishedRun: (attempt: PracticeAttempt & PracticeDetail & { attemptId?: string }) => void
}

export const useGameStore = create<GameState>((set, get) => ({
  status: 'idle',
  mode: 'practice',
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
  intro: null,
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
    const { exerciseId, playerColor: forcedPlayerColor, autoPlayFirst = false, intro = null, mode = 'practice' } = options
    const firstMove = firstChild(movesTree, null)
    // The side to move plays the first move: that is the student unless the first move is
    // flagged as the opponent's. Reading it from the FEN covers exercises that start
    // mid-game with Black to move (cards of a Black repertoire).
    const sideToMove = initialFen.split(' ')[1] === 'b' ? 'black' : 'white'
    const otherSide = sideToMove === 'white' ? 'black' : 'white'
    const playerColor = forcedPlayerColor ?? (firstMove?.isOpponentResponse ? otherSide : sideToMove)
    const initialComment = autoPlayFirst
      ? coachLine.copy('watchBlunder')
      : intro
        ? coachLine.text(intro)
        : coachLine.copy('yourTurn')

    set({
      fen: initialFen,
      initialFen,
      initialComment,
      comment: initialComment,
      moveComments: [],
      exerciseMoves: movesTree,
      currentNodeId: null,
      playerColor,
      mode,
      // A line that opens with the opponent's move (a Black repertoire) starts with its reply.
      status: autoPlayFirst ? 'waiting' : firstMove?.isOpponentResponse ? 'thinking' : 'idle',
      exerciseId: exerciseId ?? null,
      autoPlayFirst,
      intro,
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
      mode: s.mode,
    })
  },

  handlePlayerMove: (orig, dest, promotion = 'q') => {
    const s = get()
    const result = ChessWrapper.playMove(s.fen, { from: orig, to: dest, promotion })
    if (!result) {
      set({ status: 'error', comment: coachLine.copy('illegalMove'), moveComments: [] })
      return false
    }

    const san = result.moveDetails.san
    const judged = judgePracticeMove(s.exerciseMoves, s.currentNodeId, san)
    if (s.mode === 'watch') {
      if (judged.kind === 'line') set({ ...standing(s, judged.node), streak: 0 })
      // The arrow is showing the move: another one is answered, never counted.
      else set({ comment: judged.kind === 'miss' ? coachLine.copy('followArrow') : coachLine.move('alsoFollow', san, result.newFen) })
      return judged.kind === 'line'
    }

    if (judged.kind === 'miss') {
      set({
        status: 'error',
        comment: coachLine.move('notTheory', san, result.newFen),
        moveComments: [],
        mistakes: s.mistakes + 1,
        missed: noted(s.missed, { move: studentMoveNumber(s.exerciseMoves, s.currentNodeId), played: san }),
        combo: 0,
      })
      return false
    }

    if (judged.kind === 'also') {
      // As good as the book's move, so it costs nothing (the combo neither grows nor breaks),
      // but the student stays here until they find the one the course teaches.
      set({ status: 'idle', comment: coachLine.move('alsoServes', san, result.newFen), moveComments: [] })
      return false
    }

    // An alternative is a right move (no mistake, the combo grows), but the board goes on from
    // the book's move, the only one the lesson scripts the continuation for.
    const expected = judged.node
    const status = nextStatus(s.exerciseMoves, expected.id, s.mode)
    const done = coachLine.copy('lessonCompleted')
    // A move found with a hint is not the student's own: it neither grows nor restarts the combo.
    const combo = s.hintLevel === 0 ? s.combo + 1 : 0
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
      comment: notice && !coachComment(expected) ? notice : said,
      moveComments,
    })
    return true
  },

  requestHint: () => {
    const s = get()
    if (s.mode !== 'practice' || (s.status !== 'idle' && s.status !== 'error')) return

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next || next.isOpponentResponse) return

    const move = studentMoveNumber(s.exerciseMoves, s.currentNodeId)
    if (s.hintLevel === 0) {
      set({ hintLevel: 1, pieceHints: s.pieceHints + 1, helped: noted(s.helped, { move, help: 'piece' }), combo: 0, status: 'idle', comment: coachLine.copy('hintPiece'), moveComments: [] })
    } else if (s.hintLevel === 1) {
      // Revealing the move replaces the piece hint that led to it, so it costs what a
      // revealed move costs, not both.
      set({
        hintLevel: 2,
        pieceHints: s.pieceHints - 1,
        revealedMoves: s.revealedMoves + 1,
        helped: s.helped.map((h) => (h.move === move ? { move, help: 'answer' } : h)),
        status: 'idle',
        comment: coachLine.move('hintMove', next.san, next.fen),
      })
    }
  },

  playNextMove: () => {
    const s = get()
    if (s.status === 'completed') return

    const next = firstChild(s.exerciseMoves, s.currentNodeId)
    if (!next) return

    // Na demonstração, "próximo" não espera: traz a resposta que falta ou joga o lance da seta.
    if (s.mode === 'watch') {
      set({ ...standing(s, next), streak: next.isOpponentResponse ? s.streak : s.streak + 1 })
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

    if (s.mode === 'watch') {
      set(standing(s, next))
      return
    }

    const status = nextStatus(s.exerciseMoves, next.id, s.mode)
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
    if (s.mode !== 'watch') return
    const stop = previousStop(s.exerciseMoves, s.currentNodeId)
    if (stop) set({ ...standing(s, findNode(s.exerciseMoves, stop.nodeId)), streak: 0 })
  },

  goBackTo: (nodeId) => {
    const s = get()
    const node = findNode(s.exerciseMoves, nodeId)
    if (s.mode === 'watch' && node) set({ ...standing(s, node), streak: 0 })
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

  restoreFinishedRun: ({ mistakes, pieceHints, revealedMoves, bestCombo = 0, missed = [], helped = [], seconds = null, attemptId }) => {
    const s = get()
    if (s.mode !== 'practice') return
    let last: ExerciseMove | undefined
    for (let next = firstChild(s.exerciseMoves, null); next; next = firstChild(s.exerciseMoves, next.id)) last = next
    if (!last) return
    set({
      fen: last.fen,
      currentNodeId: last.id,
      status: 'completed',
      hintLevel: 0,
      mistakes,
      pieceHints,
      revealedMoves,
      missed,
      helped,
      // Played before the reload: this page's clock knows nothing about it.
      startedAt: null,
      seconds,
      combo: 0,
      bestCombo,
      attemptId: attemptId ?? null,
      comment: landingComment('completed', last, coachLine.copy('lessonCompleted'), coachLine.copy('lessonCompleted')),
      moveComments: [],
    })
  },
}))
