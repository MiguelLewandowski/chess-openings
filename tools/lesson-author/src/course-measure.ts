import { ALSO_GOOD_MAX_LOSS, alternativesTo, hasOneAnswer, MISS_MIN_LOSS, popularMistakes, positionKey, SHARE_MIN_GAMES, WHY_MAX_LENGTH, type MoveAlternatives, type PopularMistake } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import type { Chapter, Color } from './chess/types'
import { contradictions, practiceMoves, studentMoves, type Contradiction, type Course } from './course'
import { alternativesOf, clampedCp, measurePosition, type Explorer, type PositionMeasure } from './measure'
import { allNodes } from './pgn/read'
import { askOf, damageOf, disobeys, MATE_MISSED, temptation, type Ask } from './reasons'
import { solvedAnswer } from './solved'
import type { Engine } from './sources/engine'
import type { Tablebase } from './sources/tablebase'

// Measures every position of a finished course where somebody moves, so that no good move of the
// student's is called a mistake. The tablebase judges up to 7 pieces; the rest goes to the engine and,
// where people have played the position, to their games.

export interface MeasureDeps {
  tablebase: Tablebase
  engine: Engine
  // Settles the moves near the border between a good move and a slip.
  deepEngine: Engine
  // Null for a course of positions set up by hand: no frequency is ever invented.
  explorer: Explorer | null
  // The sentences are written in Portuguese; a course in another language gets none.
  portuguese: boolean
  reasons: Reason[]
  onProgress?: (done: number, total: number) => void
}

// A sentence somebody wrote for one wrong move, instead of the automatic one. For a move that also
// serves, it says why this exercise does not take it: the move becomes a slip.
export interface Reason {
  fen: string
  san: string
  why: string
}

// What pnpm lessons:alternatives reads. `answers`: for each move the course plays there, the others.
export interface MeasuredPosition {
  fen: string
  games?: number
  moves: { san: string; share: number }[]
  answers?: Record<string, MoveAlternatives>
}

export interface CourseMeasure {
  positions: MeasuredPosition[]
  // Of the student: positions measured, with another good move, and the ones nobody could judge.
  measured: number
  withOther: number
  unanswered: string[]
  mistakes: number
  withReason: number
  // Where the course plays a move that keeps less than another one does.
  weaker: string[]
  conflicts: Contradiction[]
  unusedReasons: Reason[]
}

interface Asked {
  fen: string
  student: Color
  // The course's moves in the position, with what the exercise asks before each.
  sans: Map<string, Ask | null>
  // False in the demonstration of a lesson whose exercise is another position: a move there is only
  // compared with the good ones.
  graded: boolean
}

export async function measureCourse(course: Course, deps: MeasureDeps): Promise<CourseMeasure> {
  const { asked, replies } = positionsOf(course)
  const answersAt = new Map<string, Record<string, MoveAlternatives>>()
  const out: CourseMeasure = { positions: [], measured: 0, withOther: 0, unanswered: [], mistakes: 0, withReason: 0, weaker: [], conflicts: [], unusedReasons: [] }
  const reasons = new Map(deps.reasons.map((r) => [`${positionKey(r.fen)}|${r.san}`, r]))
  const used = new Set<string>()
  const total = asked.length + (deps.explorer ? replies.length : 0)

  for (const [i, position] of asked.entries()) {
    const { fen, sans } = position
    const { games, shares, answers } = await measureAsked(position, deps, out.weaker)
    for (const answer of Object.values(answers)) {
      for (const move of answer.also.filter((m) => reasons.has(`${positionKey(fen)}|${m.san}`))) {
        answer.also = answer.also.filter((m) => m !== move)
        answer.slip = [...(answer.slip ?? []), { ...move, loss: 0, line: replyTo(fen, move.san) }]
      }
      for (const mistake of popularMistakes(answer)) {
        const key = `${positionKey(fen)}|${mistake.san}`
        const written = reasons.get(key)?.why
        if (written) used.add(key)
        const why = written ?? (deps.portuguese ? mistake.why : undefined)
        if (why && why.length > WHY_MAX_LENGTH) throw new Error(`o motivo de ${mistake.san} em ${fen} tem ${why.length} letras; o limite é ${WHY_MAX_LENGTH}`)
        if (why) mistake.why = why
        else delete mistake.why
      }
    }
    const missing = [...sans.keys()].filter((san) => !answers[san])
    if (missing.length > 0) out.unanswered.push(`${missing.join(', ')} em ${fen}`)
    if (Object.keys(answers).length > 0) {
      const found = Object.values(answers)[0]
      out.measured++
      if (found.also.length > 0) out.withOther++
      out.mistakes += popularMistakes(found).length
      out.withReason += popularMistakes(found).filter((m) => m.why).length
      out.positions.push({ fen, games, moves: shares, answers })
      answersAt.set(positionKey(fen), answers)
    }
    deps.onProgress?.(i + 1, total)
  }

  for (const [i, fen] of (deps.explorer ? replies : []).entries()) {
    const stats = await deps.explorer!.query(fen, 'amateurs')
    if (stats) out.positions.push({ fen, games: stats.total, moves: stats.moves.map(({ san, share }) => ({ san, share })) })
    deps.onProgress?.(asked.length + i + 1, total)
  }

  const moves = [...studentMoves(course), ...practiceMoves(course)]
  for (const { node } of moves) node.alternatives = answersAt.get(positionKey(node.fenBefore))?.[node.san] ?? null
  out.conflicts = contradictions(course, moves)
  out.unusedReasons = [...reasons].filter(([key]) => !used.has(key)).map(([, reason]) => reason)
  return out
}

// Any legal reply: the reason is about what the exercise asks, not about a punishment.
const replyTo = (fen: string, san: string): string[] => new Chess(new Chess(fen).move(san).after).moves().slice(0, 1)

function positionsOf(course: Course): { asked: Asked[]; replies: string[] } {
  const asked = new Map<string, Asked>()
  const replies = new Map<string, string>()
  for (const { chapter, cards, practice } of course.lessons) {
    const graded = [...cards.map((c) => c.chapter), ...(practice ? [practice] : [])]
    // The exercises first: what they ask weighs more than the same position in the demonstration.
    for (const source of [...graded, chapter]) {
      const isExercise = source !== chapter || !practice
      for (const node of allNodes(source.roots)) {
        const key = positionKey(node.fenBefore)
        if (node.color !== source.studentColor) {
          replies.set(key, node.fenBefore)
          continue
        }
        const position = asked.get(key) ?? { fen: node.fenBefore, student: node.color, sans: new Map<string, Ask | null>(), graded: false }
        if (!position.sans.has(node.san)) position.sans.set(node.san, isExercise ? askOf(promptOf(source, node.fenBefore), node.san) : null)
        if (isExercise) position.graded = true
        asked.set(key, position)
      }
    }
  }
  return { asked: [...asked.values()], replies: [...replies.values()] }
}

// The last words the student reads before moving: the reply's comment or the exercise's introduction.
function promptOf(chapter: Chapter, fen: string): string {
  const before = allNodes(chapter.roots).find((n) => n.fenAfter === fen)
  return (before ? before.authorComment : chapter.intro) ?? ''
}

interface Measured {
  games?: number
  shares: { san: string; share: number }[]
  answers: Record<string, MoveAlternatives>
}

async function measureAsked({ fen, student, sans, graded }: Asked, deps: MeasureDeps, weaker: string[]): Promise<Measured> {
  const answers: Record<string, MoveAlternatives> = {}
  for (const [san, ask] of sans) {
    const solved = await solvedAnswer(fen, san, deps.tablebase, { ask, taught: sans.keys(), graded })
    if (!solved) continue
    answers[san] = solved.alternatives
    if (solved.better.length > 0) weaker.push(`${san} em ${fen}: ${solved.better.join(', ')} dá mais`)
  }
  if (Object.keys(answers).length > 0) return { shares: [], answers }

  const stats = (await deps.explorer?.query(fen, 'amateurs')) ?? null
  if (stats && stats.total >= SHARE_MIN_GAMES) {
    const measure = await measurePosition(fen, student, deps.engine, deps.explorer!, [...sans.keys()])
    for (const san of sans.keys()) {
      const found = measure && (await secondLook(fen, student, measure, san, deps))
      if (found) answers[san] = explained(fen, found)
    }
    return { games: stats.total, shares: stats.moves.map(({ san, share }) => ({ san, share })), answers }
  }
  for (const [san, ask] of sans) {
    const found = await setUpAnswer(fen, student, san, ask, deps)
    if (found) answers[san] = graded ? found : { also: found.also, miss: [] }
  }
  return { shares: [], answers }
}

// Pawns. Near the border the quick measure is often wrong: of 103 popular moves it called a mistake
// in one course, 24 were as good as the course's. None of those had lost more than this.
const NEAR_LOSS = 0.5
// Further where the course's move would be the only answer: another good one spoils the question.
const NEAR_LOSS_OF_ONE_ANSWER = 0.8

async function secondLook(fen: string, student: Color, measure: PositionMeasure, san: string, deps: MeasureDeps): Promise<MoveAlternatives | null> {
  const quick = alternativesOf(measure, san)
  const own = measure.moves.find((m) => m.san === san)
  if (!quick || !own) return quick
  const near = hasOneAnswer(own.share, quick) ? NEAR_LOSS_OF_ONE_ANSWER : NEAR_LOSS
  const unsure = popularMistakes(quick).filter((m) => m.loss <= near).map((m) => m.san)
  if (unsure.length === 0) return quick

  const book = await settled(fen, own, student, deps)
  const moves: PositionMeasure['moves'] = []
  for (const move of measure.moves) {
    if (!unsure.includes(move.san)) {
      moves.push(move)
      continue
    }
    const { cp, line } = await settled(fen, move, student, deps)
    // Deep against deep; the moves nobody looked at again stay quick against quick.
    moves.push({ ...move, line, cp: own.cp - (book.cp - cp) })
  }
  return alternativesOf({ ...measure, moves }, san)
}

const explained = (fen: string, { also, miss, slip }: MoveAlternatives): MoveAlternatives => {
  const explain = (m: PopularMistake): PopularMistake => {
    const why = damageOf(fen, m.san, m.line)
    return why ? { ...m, why } : m
  }
  return { also, miss: miss.map(explain), ...(slip ? { slip: slip.map(explain) } : {}) }
}

// --- A position set up by hand with more than 7 pieces --------------------------------------

const MAX_MISTAKES = 6
const STILL_WON_CP = 500
const BORDER_CP = { from: 15, to: 60 }
const ALSO_CP = ALSO_GOOD_MAX_LOSS * 100
const MISTAKE_CP = MISS_MIN_LOSS * 100

interface Rated {
  san: string
  cp: number
  line: string[]
}

// Nobody has played it, so the engine rates every legal move and the mistakes kept are the tempting ones.
async function setUpAnswer(fen: string, student: Color, san: string, ask: Ask | null, deps: MeasureDeps): Promise<MoveAlternatives | null> {
  const legal = new Chess(fen).moves()
  const analysis = await deps.engine.analyse(fen, legal.length)
  const rated = (analysis?.lines ?? []).flatMap((line): Rated[] => {
    const cp = clampedCp(line, student)
    return cp === null ? [] : [{ san: line.san[0], cp, line: line.san.slice(1) }]
  })
  const own = rated.find((m) => m.san === san)
  if (!own) return null

  const book = await settled(fen, own, student, deps)
  const others: Rated[] = []
  for (const move of rated.filter((m) => m !== own)) {
    const loss = own.cp - move.cp
    others.push(loss >= BORDER_CP.from && loss <= BORDER_CP.to ? await settled(fen, move, student, deps) : move)
  }

  const mates = san.endsWith('#')
  const refused = new Map<string, string>()
  const asked: Rated[] = []
  for (const move of others) {
    const loss = book.cp - move.cp
    if (mates && !move.san.endsWith('#') && move.cp >= STILL_WON_CP) refused.set(move.san, MATE_MISSED)
    else if (!mates && ask?.obeys(move.san) && (ask.any || loss < MISTAKE_CP)) asked.push(move)
    else if (ask && !ask.obeys(move.san) && loss <= ALSO_CP) refused.set(move.san, disobeys(ask))
  }
  const toDomain = (m: Rated) => ({ san: m.san, share: 1, evaluation: m.cp / 100, line: m.line })
  const { also, miss, slip = [] } = explained(fen, alternativesTo(toDomain(book), others.filter((m) => !refused.has(m.san) && !asked.includes(m)).map(toDomain)))
  const tempting = [...miss, ...slip].sort((a, b) => temptation(fen, b.san, san) - temptation(fen, a.san, san)).slice(0, MAX_MISTAKES)
  const uncounted = <T extends { share: number }>(m: T): T => ({ ...m, share: 0 })
  const slips = [
    ...slip.filter((m) => tempting.includes(m)).map(uncounted),
    ...others.filter((m) => refused.has(m.san)).map((m): PopularMistake => ({ san: m.san, share: 0, loss: 0, line: m.line.slice(0, 1), why: refused.get(m.san) })),
  ]
  return { also: [...asked.map(({ san }) => ({ san, share: 0 })), ...also.map(uncounted)], miss: miss.filter((m) => tempting.includes(m)).map(uncounted), ...(slips.length > 0 ? { slip: slips } : {}) }
}

async function settled(fen: string, move: Rated, student: Color, { deepEngine }: MeasureDeps): Promise<Rated> {
  const chess = new Chess(fen)
  chess.move(move.san)
  if (chess.isGameOver()) return move
  const line = (await deepEngine.analyse(chess.fen(), 1))?.lines[0]
  const cp = clampedCp(line, student)
  return line && cp !== null ? { san: move.san, cp, line: line.san } : move
}

