import { Chess } from 'chess.js'
import { MAX_TABLEBASE_PIECES, pieceCount, type Outcome, type Tablebase, type TablebaseMove } from '../sources/tablebase'
import { walkLesson, type Problem, type StudentStep } from '../tutorial/check'
import type { Tutorial, TutorialLesson } from '../tutorial/pgn'

// The tablebase as the judge of an endgame lesson. With 7 pieces or fewer every position is
// solved, so instead of "the engine thinks" we can say:
//   - no move of the lesson (demonstration, student answer or opponent reply) throws away the
//     result of whoever plays it: a win stays a win, a draw stays a draw;
//   - in a step marked 'best', no move left out of `accept` keeps the result as well as the
//     accepted ones (for a win: as fast or faster), so a student who finds it is never told
//     he is wrong.
// Every entry of `accept` is judged like a move of the lesson, so an alternative (a middle step's
// "also right") never keeps less than the book's move: a win stays a win, a draw stays a draw.
// Lessons with more pieces go to the engine (see lessonsForEngine).

const NAME: Record<Outcome, string> = { win: 'vitória', draw: 'empate', loss: 'derrota' }
const RANK: Record<Outcome, number> = { loss: 0, draw: 1, win: 2 }

// Lessons the tablebase cannot judge: some position has more than 7 pieces. Pieces only leave
// the board, so the starting positions decide.
export function lessonsForEngine(tutorial: Tutorial): TutorialLesson[] {
  return tutorial.lessons.filter((l) => pieceCount(l.demo.fen) > MAX_TABLEBASE_PIECES || pieceCount(l.practice.fen) > MAX_TABLEBASE_PIECES)
}

interface Played {
  where: string
  fenBefore: string
  san: string
  reply: boolean
}

function playedMoves(lesson: TutorialLesson): { moves: Played[]; steps: StudentStep[] } {
  const { moves, steps } = walkLesson(lesson)
  const played: Played[] = moves.map((m) => ({ where: m.where, fenBefore: m.fenBefore, san: m.san, reply: m.where.endsWith('resposta') }))
  const { opening } = lesson.practice
  if (opening) played.unshift({ where: `${lesson.title} (prática, lance de abertura)`, fenBefore: lesson.practice.fen, san: opening.san, reply: true })
  return { moves: played, steps }
}

// chess.js and the tablebase write the same SAN; normalising the author's text ("e8Q", no "+")
// first keeps the comparison honest.
function sanOf(fen: string, san: string): string {
  return new Chess(fen).move(san).san
}

function find(moves: TablebaseMove[], san: string): TablebaseMove | undefined {
  return moves.find((m) => m.san === san)
}

const show = (move: TablebaseMove) => `${move.san} ${move.outcome ? NAME[move.outcome] : '?'}${move.distance !== null ? ` ${move.distance}` : ''}`

export async function tablebaseProblems(tutorial: Tutorial, tablebase: Tablebase, log: (line: string) => void = () => {}): Promise<Problem[]> {
  const problems: Problem[] = []
  const forEngine = new Set(lessonsForEngine(tutorial))
  for (const lesson of tutorial.lessons) {
    if (forEngine.has(lesson)) {
      log(`--   ${lesson.title}: mais de ${MAX_TABLEBASE_PIECES} peças, fica para a engine`)
      continue
    }
    let walk: { moves: Played[]; steps: StudentStep[] }
    try {
      walk = playedMoves(lesson)
    } catch (error) {
      problems.push({ where: lesson.title, message: (error as Error).message })
      continue
    }
    for (const move of walk.moves) {
      const problem = await judgeMove(move, tablebase, log)
      if (problem) problems.push({ where: move.where, message: problem })
    }
    for (const step of walk.steps) {
      const { problem, detail } = await judgeTablebaseStep(step, tablebase)
      log(`${problem ? 'ERRO' : 'ok  '} ${step.where} [${step.engine}]: ${detail}`)
      if (problem) problems.push({ where: step.where, message: problem })
    }
  }
  return problems
}

async function judgeMove(move: Played, tablebase: Tablebase, log: (line: string) => void): Promise<string | null> {
  const label = move.reply ? 'a resposta' : 'o lance'
  const result = await tablebase.probe(move.fenBefore)
  if (!result) return `sem resposta da tablebase para ${move.fenBefore}`
  if (!result.outcome) return `a tablebase não sabe o resultado de ${move.fenBefore}`
  const san = sanOf(move.fenBefore, move.san)
  const entry = find(result.moves, san)
  if (!entry?.outcome) return `a tablebase não tem o resultado de ${san} em ${move.fenBefore}`
  if (RANK[entry.outcome] < RANK[result.outcome]) {
    return `${label} ${san} entrega o resultado: ${NAME[result.outcome]} vira ${NAME[entry.outcome]} (a tablebase prefere ${result.moves.filter((m) => m.outcome === result.outcome).slice(0, 3).map((m) => m.san).join(', ')})`
  }
  // A defender who resists less than he could makes the lesson look easier than it is: worth a
  // look, not a failure.
  if (move.reply && result.outcome === 'loss' && entry.distance !== null) {
    const longest = Math.max(...result.moves.filter((m) => m.outcome === 'loss').map((m) => m.distance ?? 0))
    if (entry.distance < longest) log(`aviso ${move.where}: ${san} perde em ${entry.distance} meios-lances; a defesa mais teimosa aguenta ${longest}`)
  }
  return null
}

export async function judgeTablebaseStep(step: StudentStep, tablebase: Tablebase): Promise<{ problem: string | null; detail: string }> {
  const result = await tablebase.probe(step.fenBefore)
  if (!result?.outcome) return { problem: null, detail: 'sem resposta da tablebase (já apontado no lance)' }
  const outcome = result.outcome
  const accepted = step.accept.map((san) => sanOf(step.fenBefore, san))
  const acceptedEntries = accepted.map((san) => find(result.moves, san)).filter((m): m is TablebaseMove => m !== undefined)
  const keeping = result.moves.filter((m) => m.outcome === outcome)
  const others = keeping.filter((m) => !accepted.includes(m.san))
  const detail = `posição: ${NAME[outcome]} | aceitos ${acceptedEntries.map(show).join(', ')} | outros que mantêm: ${others.length ? others.slice(0, 6).map(show).join(', ') : 'nenhum'}`
  if (step.engine !== 'best' || acceptedEntries.length === 0) return { problem: null, detail }

  const distances = acceptedEntries.map((m) => m.distance)
  const known = distances.every((d): d is number => d !== null)
  const rival = others.find((m) => {
    if (outcome === 'draw' || !known || m.distance === null) return true
    // A win: as fast as the slowest accepted move, or faster. A loss: resisting as long as the
    // most stubborn accepted move, or longer.
    return outcome === 'win' ? m.distance <= Math.max(...distances) : m.distance >= Math.min(...distances)
  })
  if (!rival) return { problem: null, detail }

  const fix = 'aceite-o também (em `accept`, depois do lance do livro) ou troque a posição'
  if (outcome === 'draw') return { problem: `${rival.san} também empata e seria marcado como erro: ${fix}`, detail }
  const verb = outcome === 'win' ? 'também ganha' : 'também resiste'
  const pace = known && rival.distance !== null ? `, em ${rival.distance} meios-lances contra ${Math.max(...(distances as number[]))} de ${accepted.join('/')}` : ''
  return { problem: `${rival.san} ${verb}${pace}, e seria marcado como erro: ${fix}`, detail }
}
