import { Chess } from 'chess.js'
import { comesBackForReview, COURSE_AUDIT_VERSION, positionKey, withTurn, type CourseAudit } from '@chess-openings/domain'
import { moveLabel, sideToMove, type Language } from './chess/notation'
import { STARTING_FEN } from './chess/types'
import { bookOf, contradictions, isLine, openingMoves, studentMoves, type Course, type StudentMove } from './course'
import { coverageOf, holeLine, openHoles, percent } from './coverage'
import { alternativesOf, cardProblem, clampedCp, lossOf, measurePosition, pendingAnswer, type Explorer, type PositionMeasure } from './measure'
import { allNodes, mainline } from './pgn/read'
import { illegalQuotes } from './quoted'
import { DECISIVE_CP } from './verify'
import type { Engine } from './sources/engine'
import { MAX_TABLEBASE_PIECES, pieceCount, type Tablebase } from './sources/tablebase'

// Checks the chess of a finished course against the engine, real games and the endgame
// tablebase, whoever wrote it. What blocks is wrong for the student; what only warns is for a
// person to look at.

export interface AuditDeps {
  engine: Engine
  // Confirms a suspicious loss before it blocks anything.
  deepEngine: Engine
  explorer: Explorer
  tablebase: Tablebase
  language: Language
  // Exceptions written down with their reason (see readWaivers), by position: a hole left open, a
  // card kept, a move the engine likes less than another.
  waived: ReadonlySet<string>
  onProgress?: (done: number, total: number) => void
}

const LOSS = { block: 50, warn: 25 }
// A model game is one somebody played: only a real mistake of the student's side stops it.
const GAME_LOSS = { block: 100, warn: 50 }
// A waiver covers a matter of taste, never a blunder.
const WAIVED_LOSS = { block: 100, warn: 25 }
// Another good move blocks a card when people play it and it is not a close call.
const POPULAR_SHARE = 0.05
const CLEARLY_AS_GOOD_CP = 20
// The first move of "what now?" is advice for a real game, where there is time to choose.
const NEXT_LOSS = 40
const STILL_WON_CP = 500
const BALANCED = { block: 100, warn: 60 }
const BETTER = { block: 0, warn: 25 }

type Findings = Pick<CourseAudit, 'blocks' | 'warnings' | 'moves' | 'worstLoss'>

export async function auditCourse(course: Course, deps: AuditDeps): Promise<Findings> {
  const found: Findings = { blocks: [], warnings: [], moves: 0, worstLoss: 0 }
  const measures = await checkMoves(course, deps, found)
  checkContradictions(course, found)
  await checkCards(course, deps, measures, found)
  await checkTexts(course, deps, found)
  await checkEndings(course, deps, found)
  await checkNext(course, deps, found)
  for (const { number, challenges } of course.lessons) {
    if (challenges) found.warnings.push(`lição ${number}: ${challenges} desafio(s), que esta conferência não lê (use lessons:challenges)`)
  }
  return found
}

// A line ends by saying what to play next, and the first move of that plan is a good one after the
// usual reply. The other moves depend on what the other side answers: a person looks at them.
async function checkNext(course: Course, deps: AuditDeps, found: Findings): Promise<void> {
  const silent: number[] = []
  for (const lesson of course.lessons) {
    // A course of endings has positions, not the end of an opening.
    if (!isLine(lesson) || lesson.challenges || lesson.chapter.initialFen !== STARTING_FEN) continue
    const last = mainline(lesson.chapter).at(-1)
    const { next, reply } = lesson.chapter.next ?? {}
    if (!last || !next) {
      silent.push(lesson.number)
      continue
    }
    const san = next.split('|')[1]?.split(':')[0].trim()
    // A line that ends in mate has nothing to play next.
    if (!san) continue
    const student = lesson.chapter.studentColor === 'w' ? 'WHITE' : 'BLACK'
    const replied = reply ? fenAfterMove(last.fenAfter, reply) : null
    // Whoever loses something takes it back first, as the page says: the plan is for the move after.
    const retaken = replied && reply?.includes('x') ? takeBack(replied, reply) : null
    const fen = retaken ? withTurn(retaken, student) : (replied ?? withTurn(last.fenAfter, student))
    if (replied && !(fenAfterMove(replied, san) && fenAfterMove(fen, san))) {
      found.blocks.push(`lição ${lesson.number}, "E agora?": ${san} não é possível depois de ${reply}, a resposta mais comum`)
      continue
    }
    const measure = await measurePosition(fen, course.student, deps.engine, NO_GAMES, [san])
    const loss = measure && lossOf(measure, san)
    if (!measure || loss === null) found.warnings.push(`lição ${lesson.number}, "E agora?": ${san} sem avaliação do motor`)
    // Waived by the position after the usual reply: the simpler plan, with the reason written down.
    // Five pawns up, a pawn more or less changes nothing for the student.
    else if (deps.waived.has(positionKey(replied ?? last.fenAfter)) && (loss <= WAIVED_LOSS.block || measure.moves[0].cp - loss >= STILL_WON_CP)) continue
    else if (loss > NEXT_LOSS) found.blocks.push(`lição ${lesson.number}, "E agora?": ${san} perde ${pawns(loss)} para ${measure.moves[0].san}`)
  }
  if (silent.length > 0) found.warnings.push(`${silent.length === 1 ? 'lição' : 'lições'} ${silent.join(', ')} sem [Next]: a linha acaba sem dizer o que jogar depois`)
}

// The cheapest piece takes back, as a beginner is taught to.
function takeBack(fen: string, capture: string): string | null {
  const square = capture.match(/x([a-h][1-8])/)?.[1]
  const takers = new Chess(fen).moves({ verbose: true }).filter((move) => move.to === square)
  return takers.sort((a, b) => 'pnbrqk'.indexOf(a.piece) - 'pnbrqk'.indexOf(b.piece))[0]?.after ?? null
}

function fenAfterMove(fen: string, san: string): string | null {
  try {
    return new Chess(fen).move(san).after
  } catch {
    return null
  }
}

export const auditHeader = (sha256: string, engine: string, players: string): Pick<CourseAudit, 'version' | 'sha256' | 'auditedAt' | 'engine' | 'players'> => ({
  version: COURSE_AUDIT_VERSION,
  sha256,
  auditedAt: new Date().toISOString().slice(0, 10),
  engine,
  players,
})

const labelOf = ({ where, node }: Pick<StudentMove, 'where' | 'node'>) => `${where}, ${moveLabel(node.moveNumber, node.color, node.san)}`
const pawns = (cp: number) => (cp / 100).toFixed(2).replace('.', ',')

const measureKey = (fen: string, san: string) => `${positionKey(fen)}|${san}`

async function checkMoves(course: Course, deps: AuditDeps, found: Findings): Promise<Map<string, PositionMeasure>> {
  const measures = new Map<string, PositionMeasure>()
  const unique = new Map(studentMoves(course).map((m) => [measureKey(m.node.fenBefore, m.node.san), m]))
  let done = 0
  for (const [key, move] of unique) {
    deps.onProgress?.(++done, unique.size)
    const { fenBefore, san, markedMistake } = move.node
    if (markedMistake) continue
    if (pieceCount(fenBefore) <= MAX_TABLEBASE_PIECES) {
      const problem = await tablebaseProblem(fenBefore, san, deps.tablebase)
      if (problem) found.blocks.push(`${labelOf(move)}: ${problem}`)
      found.moves++
      continue
    }
    const limits = move.part === 'GAMES' ? GAME_LOSS : deps.waived.has(positionKey(fenBefore)) ? WAIVED_LOSS : LOSS
    const measure = await measurePosition(fenBefore, course.student, deps.engine, deps.explorer, [san])
    const loss = measure && lossOf(measure, san)
    if (!measure || loss === null) {
      found.warnings.push(`${labelOf(move)}: sem avaliação do motor`)
      continue
    }
    measures.set(key, measure)
    found.moves++
    let confirmed = loss
    if (loss > limits.warn) {
      const deep = await measurePosition(fenBefore, course.student, deps.deepEngine, NO_GAMES, [san])
      confirmed = (deep && lossOf(deep, san)) ?? loss
    }
    found.worstLoss = Math.max(found.worstLoss, confirmed / 100)
    if (confirmed <= limits.warn) continue
    const message = `${labelOf(move)}: perde ${pawns(confirmed)} para ${moveLabel(move.node.moveNumber, move.node.color, measure.moves[0].san)}`
    if (confirmed > limits.block) found.blocks.push(message)
    else found.warnings.push(message)
  }
  return measures
}

const NO_GAMES: Explorer = { query: async () => null }

const OUTCOME = { win: 'ganha', draw: 'empatada', loss: 'perdida' } as const

async function tablebaseProblem(fen: string, san: string, tablebase: Tablebase): Promise<string | null> {
  const truth = await tablebase.probe(fen)
  const played = truth?.moves.find((m) => m.san === san)
  if (!truth?.outcome || !played?.outcome || played.outcome === truth.outcome) return null
  return `a posição está ${OUTCOME[truth.outcome]} e fica ${OUTCOME[played.outcome]}`
}

function checkContradictions(course: Course, found: Findings): void {
  for (const { asked, taught } of contradictions(course)) {
    const message = `${labelOf(asked)}: na mesma posição, ${labelOf(taught)}`
    if (taught.graded) found.blocks.push(message)
    else found.warnings.push(`${message} (só na demonstração)`)
  }
}

async function checkCards(course: Course, deps: AuditDeps, measures: Map<string, PositionMeasure>, found: Findings): Promise<void> {
  const seen = new Map<string, string>()
  const reach = await checkCoverage(course, deps, found)
  for (const lesson of course.lessons) {
    for (const card of lesson.cards) {
      const name = `lição ${lesson.number}, cartão "${card.title}"`
      const key = positionKey(card.chapter.initialFen)
      const first = seen.get(key)
      if (first) {
        found.blocks.push(`${name}: repete a posição de ${first}`)
        continue
      }
      seen.set(key, name)
      // The question of a model game is what was played in it, not the only good move.
      if (lesson.part === 'GAMES') continue

      const answer = card.chapter.roots[0]
      const measure = answer && measures.get(measureKey(answer.fenBefore, answer.san))
      if (!answer || !measure) continue
      // The student who plays another good move must hear that it is good.
      const declared = new Set(answer.alternatives?.also.map((a) => a.san))
      const missing = (alternativesOf(measure, answer.san)?.also ?? []).filter((a) => !declared.has(a.san))
      const matters = missing.filter((a) => a.share >= POPULAR_SHARE && lossOf(measure, a.san)! <= lossOf(measure, answer.san)! + CLEARLY_AS_GOOD_CP)
      if (matters.length > 0) found.blocks.push(`${name}: ${matters.map((a) => a.san).join(', ')} também serve e contaria como erro`)
      const minor = missing.filter((a) => !matters.includes(a))
      if (minor.length > 0) found.warnings.push(`${name}: ${minor.map((a) => a.san).join(', ')} também serve(m), mas quase ninguém joga ou é por pouco`)
      if (!reach || deps.waived.has(key)) continue
      // A rare position only costs the student when it comes back for review: a Critical card is a
      // question inside the lesson.
      const rareCounts = isLine(lesson) && comesBackForReview(card.kind)
      const problem = cardProblem(measure, answer.san, rareCounts ? (reach.get(key) ?? 0) : 1)
      if (problem) found.blocks.push(`${name}: não merece cartão, ${problem}`)
    }
  }
}

// Also reports the holes. Null for a course that is not an opening.
async function checkCoverage(course: Course, deps: AuditDeps, found: Findings): Promise<ReadonlyMap<string, number> | null> {
  const opening = openingMoves(course)
  if (!opening) return null
  const coverage = await coverageOf(bookOf(course, 'written'), opening[opening.length - 1].fenAfter, course.student, (fen) => deps.explorer.query(fen, 'amateurs'))
  for (const hole of openHoles(coverage.holes, deps.waived)) {
    found.blocks.push(`sem resposta para ${holeLine(opening, hole)}: ${percent(hole.reach)} das partidas`)
  }
  return coverage.reach
}

// What a comment promises about the position it is on. Only the clear statements: a rule that
// guesses at the meaning of a sentence raises more false alarms than errors.
const DECISIVE = /vantagem (?:já )?(?:é |passa a ser )?decisiva|partida (?:está )?(?:praticamente )?decidida|decisive advantage|advantage is decisive|(?:is|position is|are) winning|ventaja decisiva/i
const BALANCED_TEXT = /posição (?:é |está |fica |segue )?(?:igual|equilibrada)|jogo (?:é |está |fica |segue )?equilibrado|position is (?:equal|balanced|level)|posición (?:es |está |queda )?(?:igual|equilibrada)/i
const BETTER_TEXT = /(?:estamos|ficamos|seguimos) (?:um pouco |ligeiramente |claramente |nitidamente )?melhor|(?:melhor|vantagem|superior) para nós|vantagem a nosso favor|we (?:are|stay) (?:slightly |clearly )?better|better for us/i

async function checkTexts(course: Course, deps: AuditDeps, found: Findings): Promise<void> {
  for (const lesson of course.lessons) {
    const chapters = [
      { where: `lição ${lesson.number}`, chapter: lesson.chapter },
      ...lesson.cards.map((card) => ({ where: `lição ${lesson.number}, cartão "${card.title}"`, chapter: card.chapter })),
    ]
    for (const { where, chapter } of chapters) {
      for (const node of allNodes(chapter.roots)) {
        const text = node.authorComment.replace(/\s+/g, ' ')
        const label = `${where}, ${moveLabel(node.moveNumber, node.color, node.san)}`
        for (const san of illegalQuotes(text, node.fenBefore, node.fenAfter, deps.language)) {
          found.blocks.push(`${label}: o texto cita ${san}, que não é legal ali`)
        }
        const [decisive, balanced, better] = [DECISIVE, BALANCED_TEXT, BETTER_TEXT].map((pattern) => pattern.test(text))
        if (!decisive && !balanced && !better) continue
        if (pieceCount(node.fenAfter) <= MAX_TABLEBASE_PIECES) continue
        const cp = clampedCp((await deps.engine.analyse(node.fenAfter, 1))?.lines[0], course.student)
        if (cp === null) continue
        const claim = (words: string) => `${label}: o texto diz "${words}", e o motor dá ${pawns(cp)}`
        if (decisive && Math.abs(cp) < DECISIVE_CP) found.blocks.push(claim('decisiva'))
        else if (balanced && Math.abs(cp) > BALANCED.block) found.blocks.push(claim('equilibrada'))
        else if (balanced && Math.abs(cp) > BALANCED.warn) found.warnings.push(claim('equilibrada'))
        else if (better && cp < BETTER.block) found.blocks.push(claim('melhor'))
        else if (better && cp < BETTER.warn) found.warnings.push(claim('melhor'))
      }
    }
  }
}

async function checkEndings(course: Course, deps: AuditDeps, found: Findings): Promise<void> {
  if (!openingMoves(course)) return
  for (const lesson of course.lessons.filter(isLine)) {
    const line = mainline(lesson.chapter)
    const last = line[line.length - 1]
    if (!last) continue
    const where = `lição ${lesson.number}`
    if (last.color !== course.student || sideToMove(last.fenAfter) === course.student) {
      found.warnings.push(`${where}: a linha principal acaba no lance do adversário`)
      continue
    }
    const pending = await pendingAnswer(last.fenAfter, course.student, deps.engine, deps.explorer)
    if (pending) {
      found.warnings.push(`${where}: a linha acaba antes de ${pending.reply} (${percent(pending.share)} jogam), que só ${pending.answer} responde bem`)
    }
  }
}
