import { Chess } from 'chess.js'

// A move of the lesson: its SAN as the author typed it (chess.js decides the final form, e.g.
// adds "+"), the comment shown after it and optional arrows ("Ge2e4").
export interface ScriptedMove {
  san: string
  comment?: string
  arrows?: string[]
  // What the comment promises about this move, checked on the board (see check.ts).
  proof?: MoveProof
}

// Claims checked with chess.js after the move is played. "c7>e8": the piece on c7 attacks an
// enemy piece on e8. "b5>c6>e8": the piece on b5 attacks c6 and, with c6 out of the way, e8
// behind it (a pin or a skewer).
export interface MoveProof {
  mate?: boolean
  check?: boolean
  stalemate?: boolean
  attacks?: string[]
  through?: string[]
}

// A step of a practice: the student's move (every entry in `accept` is a right answer), the
// feedback shown after it, and the opponent's reply, whose comment carries the next instruction.
// The first entry of `accept` is the book's move. On the last step every entry ends the practice;
// on a middle step the others are alternatives: the app accepts them, says the book's move and
// goes on from it (the reply and the next steps only follow the book's move).
export interface PracticeStep {
  accept: string[]
  comment: string
  reply?: ScriptedMove
  proof?: MoveProof
  // How the engine judges the student's move (see check.ts): 'sound' (default) — no accepted
  // move throws the position away; 'best' — besides that, every move left out of `accept` is
  // clearly worse, so a student who finds another good move is never told it is wrong.
  engine?: 'sound' | 'best'
}

export interface TutorialLesson {
  title: string
  // The side the student plays (and sees at the bottom of the board). White by default.
  orientation?: 'white' | 'black'
  demo: { fen: string; moves: ScriptedMove[] }
  practice: { title: string; fen: string; intro: string; opening?: ScriptedMove; steps: PracticeStep[] }
}

export interface Tutorial {
  studyName: string
  lessons: TutorialLesson[]
}

// Writes the tutorial as one PGN game per chapter: each lesson (the demonstration) followed by
// its "<lesson> | Prática: ..." chapter. Every move is played in chess.js first, because the
// importer silently drops a line at the first move it cannot play.
export function tutorialToPgn(tutorial: Tutorial): string {
  const games: string[] = []
  for (const lesson of tutorial.lessons) {
    const orientation = lesson.orientation ?? 'white'
    games.push(game(tutorial.studyName, lesson.title, orientation, lesson.demo.fen, '', demoMovetext(lesson)))
    const { practice } = lesson
    games.push(
      game(
        tutorial.studyName,
        `${lesson.title} | Prática: ${practice.title}`,
        orientation,
        practice.fen,
        practice.intro,
        practiceMovetext(lesson),
      ),
    )
  }
  return games.join('\n\n') + '\n'
}

function game(studyName: string, chapter: string, orientation: string, fen: string, intro: string, movetext: string): string {
  const tags = [
    ['Event', `${studyName}: ${chapter}`],
    ['Site', '?'],
    ['Result', '*'],
    ['StudyName', studyName],
    ['ChapterName', chapter],
    ['Orientation', orientation],
    ['SetUp', '1'],
    ['FEN', fen],
  ]
  const header = tags.map(([k, v]) => `[${k} "${v.replace(/"/g, "'")}"]`).join('\n')
  const lead = intro ? `{${clean(intro)}} ` : ''
  return `${header}\n\n${lead}${movetext} *`
}

function demoMovetext(lesson: TutorialLesson): string {
  const chess = load(lesson.demo.fen, lesson.title)
  return lesson.demo.moves.map((move, i) => token(chess, move, i === 0, lesson.title)).join(' ')
}

function practiceMovetext(lesson: TutorialLesson): string {
  const { practice } = lesson
  const where = `${lesson.title} (prática)`
  const chess = load(practice.fen, where)
  const parts: string[] = []
  if (practice.opening) parts.push(token(chess, practice.opening, true, where))

  practice.steps.forEach((step, i) => {
    const last = i === practice.steps.length - 1
    if (last && step.reply) throw new Error(`${where}: o último passo não tem resposta do adversário`)
    if (!last && !step.reply) throw new Error(`${where}: o passo ${i + 1} precisa da resposta do adversário`)

    const first = parts.length === 0
    const fenBefore = chess.fen()
    const [main, ...alternatives] = step.accept
    parts.push(token(chess, { san: main, comment: step.comment }, first, where))
    // Alternatives are single-move variations of the main answer. On the last step each keeps
    // the feedback, the practice's closing words; on a middle step the feedback is about the
    // book's move, so it is left out (the app says its own words, see PracticeMove in the domain).
    for (const alternative of alternatives) {
      const branch = load(fenBefore, where)
      parts.push(`(${token(branch, { san: alternative, comment: last ? step.comment : undefined }, true, where)})`)
    }
    if (step.reply) parts.push(token(chess, step.reply, true, where))
  })
  return parts.join(' ')
}

function load(fen: string, where: string): Chess {
  try {
    return new Chess(fen)
  } catch (error) {
    throw new Error(`${where}: FEN inválido (${fen}): ${(error as Error).message}`)
  }
}

// "3. Rf5 {comment}" or "3... Kg7 {comment}"; the number is written on White's moves and on the
// first move of a sequence (or of a variation), as PGN requires.
function token(chess: Chess, move: ScriptedMove, startsSequence: boolean, where: string): string {
  const moveNumber = chess.moveNumber()
  const white = chess.turn() === 'w'
  let played
  try {
    played = chess.move(move.san)
  } catch {
    throw new Error(`${where}: lance ilegal ${move.san} em ${chess.fen()}`)
  }
  const prefix = white ? `${moveNumber}. ` : startsSequence ? `${moveNumber}... ` : ''
  const arrows = move.arrows?.length ? ` [%cal ${move.arrows.join(',')}]` : ''
  const comment = move.comment || arrows ? ` {${clean(move.comment ?? '')}${arrows}}` : ''
  return `${prefix}${played.san}${comment}`
}

function clean(text: string): string {
  return text.replace(/[{}]/g, '').trim()
}
