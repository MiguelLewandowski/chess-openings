import { Chess, type Color, type Square } from 'chess.js'
import { studentCp, type Engine } from '../sources/engine'
import { styleProblems } from '../style'
import { tutorialToPgn, type MoveProof, type Tutorial, type TutorialLesson } from './pgn'

// Proof that a tutorial teaches nothing wrong. Two layers:
//   - on the board (chess.js, always): every move is legal, every student move is played by
//     the side the student holds, and each `proof` holds (a mate is mate, a fork attacks both
//     pieces, a pin lines up the pieces it names);
//   - with an engine (Stockfish): no accepted answer throws the position away, and in a step
//     marked 'best' every move left out of `accept` is clearly worse.

export interface Problem {
  where: string
  message: string
}

// A score this high (in centipawns, from the student's side) is a win the student keeps
// whatever accepted move he picks.
export const WINNING_CP = 300
// How much worse than the engine's choice an accepted move may be in a balanced position.
export const SOUND_TOLERANCE_CP = 80
// In a 'best' step, how much worse every move left out of `accept` must be.
export const BEST_GAP_CP = 150

interface PlayedMove {
  where: string
  fenBefore: string
  san: string
  proof?: MoveProof
}

export interface StudentStep {
  where: string
  fenBefore: string
  accept: string[]
  engine: 'sound' | 'best'
  student: Color
}

// Replays a lesson (demonstration and practice) and lists the moves to check. Throws on an
// illegal move, like the PGN writer.
export function walkLesson(lesson: TutorialLesson): { moves: PlayedMove[]; steps: StudentStep[] } {
  const moves: PlayedMove[] = []
  const steps: StudentStep[] = []

  const demo = new Chess(lesson.demo.fen)
  lesson.demo.moves.forEach((move, i) => {
    moves.push({ where: `${lesson.title} (demonstração, lance ${i + 1})`, fenBefore: demo.fen(), san: move.san, proof: move.proof })
    demo.move(move.san)
  })

  const { practice } = lesson
  const board = new Chess(practice.fen)
  if (practice.opening) board.move(practice.opening.san)
  practice.steps.forEach((step, i) => {
    const where = `${lesson.title} (prática, passo ${i + 1})`
    const fenBefore = board.fen()
    for (const san of step.accept) moves.push({ where, fenBefore, san, proof: step.proof })
    steps.push({ where, fenBefore, accept: step.accept, engine: step.engine ?? 'sound', student: board.turn() })
    board.move(step.accept[0])
    if (step.reply) {
      moves.push({ where: `${where}, resposta`, fenBefore: board.fen(), san: step.reply.san, proof: step.reply.proof })
      board.move(step.reply.san)
    }
  })
  return { moves, steps }
}

export function boardProblems(tutorial: Tutorial): Problem[] {
  const problems: Problem[] = []
  try {
    tutorialToPgn(tutorial)
  } catch (error) {
    return [{ where: tutorial.studyName, message: (error as Error).message }]
  }

  for (const lesson of tutorial.lessons) {
    const { moves, steps } = walkLesson(lesson)
    for (const move of moves) {
      if (move.proof) problems.push(...proofProblems(move).map((message) => ({ where: move.where, message })))
    }
    const side = (lesson.orientation ?? 'white') === 'white' ? 'w' : 'b'
    for (const step of steps) {
      if (step.student !== side) problems.push({ where: step.where, message: `é a vez das ${step.student === 'w' ? 'brancas' : 'pretas'}, mas o aluno joga com as outras` })
    }
    for (const message of styleProblems(lessonTexts(lesson), lesson.title)) problems.push({ where: lesson.title, message })
    const material = materialProblem(lesson)
    if (material) problems.push({ where: `${lesson.title} (prática)`, message: material })
  }
  return problems
}

// "Peça ganha", "ganhou a dama", "ganha material", "ganhou 2 pontos": a promise of material.
// "o final está ganho" names no material and promises nothing to count.
const MATERIAL_CLAIM = /\bganh\w*\b[^.!?]*\b(?:peça|material|pontos?|dama|torre|bispo|cavalo|peão|qualidade)\b|\bpeça ganha\b/i
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function balance(chess: Chess, side: Color): number {
  let total = 0
  for (const row of chess.board()) for (const piece of row) if (piece) total += (piece.color === side ? 1 : -1) * VALUE[piece.type]
  return total
}

// What the side to move takes back for free at the end of the line: the best capture, counting
// the capturing piece as lost when the student defends the square. One move deep, on purpose:
// it catches the bishop left hanging after "peça ganha" (1.d5 a6 2.dxc6 axb5).
function bestTakeBack(chess: Chess, student: Color): number {
  let best = 0
  for (const move of chess.moves({ verbose: true })) {
    if (!move.captured) continue
    const defended = chess.isAttacked(move.to, student)
    best = Math.max(best, VALUE[move.captured] - (defended ? VALUE[move.piece] : 0))
  }
  return best
}

// When the practice promises material, the main line must end with the student ahead of where
// he started, after the opponent's best take-back.
export function materialProblem(lesson: TutorialLesson): string | null {
  const { practice } = lesson
  const texts = [practice.intro, ...practice.steps.flatMap((s) => [s.comment, s.reply?.comment ?? ''])]
  if (!texts.some((text) => MATERIAL_CLAIM.test(text))) return null

  const board = new Chess(practice.fen)
  if (practice.opening) board.move(practice.opening.san)
  const student = board.turn()
  const start = balance(board, student)
  for (const step of practice.steps) {
    board.move(step.accept[0])
    if (step.reply) board.move(step.reply.san)
  }
  if (board.isCheckmate()) return null
  const end = balance(board, student) - (board.turn() === student ? 0 : bestTakeBack(board, student))
  return end > start ? null : `o texto promete ganho de material, mas a linha termina com saldo ${end - start >= 0 ? '+' : ''}${end - start} para o aluno`
}

export function lessonTexts(lesson: TutorialLesson): string[] {
  const { demo, practice } = lesson
  return [
    ...demo.moves.map((m) => m.comment ?? ''),
    practice.intro,
    practice.opening?.comment ?? '',
    ...practice.steps.flatMap((s) => [s.comment, s.reply?.comment ?? '']),
  ].filter(Boolean)
}

function proofProblems({ fenBefore, san, proof }: PlayedMove): string[] {
  if (!proof) return []
  const chess = new Chess(fenBefore)
  const mover = chess.turn()
  const played = chess.move(san).san
  const problems: string[] = []
  if (proof.mate && !chess.isCheckmate()) problems.push(`${played} deveria dar xeque-mate e não dá`)
  if (proof.check && !chess.inCheck()) problems.push(`${played} deveria dar xeque e não dá`)
  if (proof.stalemate && !chess.isStalemate()) problems.push(`${played} deveria afogar o rei e não afoga`)

  for (const claim of proof.attacks ?? []) {
    const [from, to] = claim.split('>') as Square[]
    const problem = ownAndEnemy(chess, mover, from, [to]) ?? (attacks(chess, from, to) ? null : `${from} não ataca ${to}`)
    if (problem) problems.push(`${played} (${claim}): ${problem}`)
  }
  for (const claim of proof.through ?? []) {
    const [from, front, back] = claim.split('>') as Square[]
    let problem = ownAndEnemy(chess, mover, from, [front, back])
    if (!problem && !attacks(chess, from, front)) problem = `${from} não ataca ${front}`
    if (!problem) {
      const without = new Chess(chess.fen(), { skipValidation: true })
      without.remove(front)
      if (!attacks(without, from, back)) problem = `com ${front} fora do caminho, ${from} não chega a ${back}`
    }
    if (problem) problems.push(`${played} (${claim}): ${problem}`)
  }
  return problems
}

function ownAndEnemy(chess: Chess, mover: Color, from: Square, targets: Square[]): string | null {
  if (chess.get(from)?.color !== mover) return `não há peça de quem jogou em ${from}`
  const missing = targets.find((square) => {
    const piece = chess.get(square)
    return !piece || piece.color === mover
  })
  return missing ? `não há peça adversária em ${missing}` : null
}

function attacks(chess: Chess, from: Square, to: Square): boolean {
  const color = chess.get(from)?.color
  return color !== undefined && chess.attackers(to, color).includes(from)
}

// ---------------------------------------------------------------------------------------
// Engine

const MATE_SCORE = 10_000

// `log` gets one line per step with the scores, for the report of the check command.
export async function engineProblems(tutorial: Tutorial, engine: Engine, log: (line: string) => void = () => {}): Promise<Problem[]> {
  const problems: Problem[] = []
  for (const lesson of tutorial.lessons) {
    let steps: StudentStep[]
    try {
      steps = walkLesson(lesson).steps
    } catch (error) {
      problems.push({ where: lesson.title, message: (error as Error).message })
      continue
    }
    for (const step of steps) {
      const { problem, detail } = await judgeStep(step, engine)
      log(`${problem ? 'ERRO' : 'ok  '} ${step.where} [${step.engine}]: ${detail}`)
      if (problem) problems.push({ where: step.where, message: problem })
    }
  }
  return problems
}

export async function judgeStep(step: StudentStep, engine: Engine): Promise<{ problem: string | null; detail: string }> {
  const chess = new Chess(step.fenBefore)
  const accepted = step.accept.map((san) => new Chess(step.fenBefore).move(san).san)
  const before = await engine.analyse(step.fenBefore, Math.min(accepted.length + 4, chess.moves().length))
  if (!before) return { problem: `sem avaliação da engine para ${step.fenBefore}`, detail: '' }
  const best = studentCp(before.lines[0], step.student) ?? 0
  const top = before.lines.map((line) => `${line.san[0]} ${show(studentCp(line, step.student) ?? 0)}`).join(', ')

  const scores: { san: string; cp: number }[] = []
  for (const san of accepted) {
    const cp = await scoreAfter(step.fenBefore, san, step.student, engine)
    if (cp === null) return { problem: `sem avaliação da engine depois de ${san}`, detail: top }
    scores.push({ san, cp })
  }
  const detail = `aceitos ${scores.map((s) => `${s.san} ${show(s.cp)}`).join(', ')} | engine ${top}`
  const worst = scores.reduce((a, b) => (b.cp < a.cp ? b : a))
  const sound = (best >= WINNING_CP && worst.cp >= WINNING_CP) || best - worst.cp <= SOUND_TOLERANCE_CP
  if (!sound) {
    const problem = `${worst.san} vale ${show(worst.cp)} e a engine prefere ${before.lines[0].san[0]} (${show(best)}): a resposta aceita entrega a vantagem`
    return { problem, detail }
  }
  if (step.engine === 'best') {
    const rival = before.lines
      .filter((line) => !accepted.includes(line.san[0]))
      .map((line) => ({ san: line.san[0], cp: studentCp(line, step.student) ?? 0 }))
      .sort((a, b) => b.cp - a.cp)[0]
    if (rival && worst.cp - rival.cp < BEST_GAP_CP) {
      const problem = `${rival.san} (${show(rival.cp)}) é quase tão bom quanto ${worst.san} (${show(worst.cp)}) e seria marcado como erro: aceite-o ou troque a posição`
      return { problem, detail }
    }
  }
  return { problem: null, detail }
}

async function scoreAfter(fenBefore: string, san: string, student: Color, engine: Engine): Promise<number | null> {
  const chess = new Chess(fenBefore)
  chess.move(san)
  if (chess.isCheckmate()) return chess.turn() === student ? -MATE_SCORE : MATE_SCORE
  if (chess.isDraw()) return 0
  const after = await engine.analyse(chess.fen(), 1)
  return after ? studentCp(after.lines[0], student) : null
}

function show(cp: number): string {
  if (Math.abs(cp) >= 9_000) return cp > 0 ? 'mate a favor' : 'mate contra'
  return `${cp >= 0 ? '+' : ''}${(cp / 100).toFixed(2)}`
}
