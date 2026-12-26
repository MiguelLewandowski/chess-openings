import { DEFAULT_LESSON_PART, STARTING_FEN, parseChallenges, parseLessonNext, parseMoveAlternatives, parseMoveSource, writeAlternativeTags, writeChallengeTags, writeLessonNext, writeLessonPart, writeShareTag, writeSourceTag, type Challenge, type Language, type LessonNext, type LessonPart, type VisualMarkers } from '@chess-openings/domain'
import { canonical, withoutRetired, type StoredExercise, type StoredLesson, type StoredMove, type StoredOpening } from './repositories/content-in-place'

// The PGN of a course as the database has it: importing it again gives the same lessons, cards,
// comments, arrows, alternatives and videos. It is how a published course is corrected when its PGN is
// lost or older than what is live: export, edit, `lessons:update-in-place`.
export function writeCoursePgn(opening: StoredOpening): string {
  const games = withoutRetired(opening).lessons.flatMap((lesson) => {
    const series = lesson.exercises.flatMap((e) => parseChallenges(e.challenges) ?? [])
    if (series.length > 0) return series.map((challenge, i) => writeChallenge(challenge, i, lesson, opening))
    const theory = lesson.exercises.find((e) => e.type === 'THEORY')
    if (!theory) throw new Error(`A lição "${lesson.title}" não tem demonstração.`)
    const orientation = studentSide(theory.moves)
    const header = { study: opening.name, language: opening.language, orientation }
    // Outside the lines the practice is always the line itself, and what it says is the takeaway.
    const takeaway = lesson.part === DEFAULT_LESSON_PART ? null : lesson.exercises.find((e) => e.type === 'PRACTICE' && !e.cardKind)?.description
    return lesson.exercises.flatMap((exercise) => {
      if (exercise === theory) return [writeGame({ ...header, chapter: lesson.title, key: lesson.sourceKey, quickStart: lesson.quickStart, part: lesson.part, promise: lesson.promise, next: parseLessonNext(lesson.next), takeaway }, exercise)]
      if (exercise.cardKind) return [writeGame({ ...header, chapter: `${lesson.title} | ${exercise.title}` }, exercise)]
      // A practice that only replays the line is made by the import, not written.
      if (lesson.part !== DEFAULT_LESSON_PART || isDefaultPractice(theory, exercise)) return []
      return [writeGame({ ...header, chapter: `${lesson.title} | Prática` }, exercise)]
    })
  })
  return `${games.join('\n\n')}\n`
}

// The student's move leaves the other side to play.
function studentSide(moves: StoredMove[]): 'white' | 'black' {
  const own = moves.find((move) => !move.isOpponentResponse)
  return own?.fen.split(' ')[1] === 'w' ? 'black' : 'white'
}

interface GameTags {
  study: string
  language: Language
  orientation: string
  chapter: string
  key?: string
  quickStart?: boolean
  part?: LessonPart
  promise?: string | null
  next?: LessonNext | null
  takeaway?: string | null
}

function writeGame(tags: GameTags, exercise: StoredExercise): string {
  const fen = exercise.initialFen ?? STARTING_FEN
  const intro = exercise.description ? `{${exercise.description}} ` : ''
  return `${writeTags(tags, fen)}\n\n${intro}${writeMoves(childrenOf(exercise.moves), null, turnOf(fen), true)} *`
}

// The first one carries what is said of the whole lesson.
function writeChallenge(challenge: Challenge, index: number, lesson: StoredLesson, opening: StoredOpening): string {
  const { fen, side, ask, marks } = challenge
  const tags = {
    study: opening.name,
    language: opening.language,
    orientation: side.toLowerCase(),
    chapter: `${lesson.title} | Desafio ${index + 1}`,
    ...(index === 0 && { key: lesson.sourceKey, quickStart: lesson.quickStart, part: lesson.part, promise: lesson.promise, takeaway: lesson.exercises.find((e) => e.challenges)?.description }),
  }
  const question = [ask, ...writeMarkers(marks)].join(' ')
  return `${writeTags(tags, fen, writeChallengeTags(challenge))}\n\n${[`{${question}}`, writeAnswers(challenge)].filter(Boolean).join(' ')} *`
}

// The move before the question, or the moves the author wrote: the right ones and the known mistakes.
function writeAnswers(challenge: Challenge): string {
  const { number, white } = turnOf(challenge.fen)
  const at = `${number}.${white ? '' : '..'}`
  if (challenge.kind === 'verdict') return challenge.move ? `${at} ${challenge.move}` : ''
  if (challenge.kind !== 'move') return ''
  const right = challenge.rule ? [] : challenge.accept.map((san) => `${at} ${san}`)
  const wrong = Object.entries(challenge.misses).map(([san, why]) => `${at} ${san} $2 {${why}}`)
  return [...right, ...wrong].map((move, i) => (i === 0 ? move : `(${move})`)).join(' ')
}

function writeTags(tags: GameTags, fen: string, more: [string, string][] = []): string {
  const lines = [
    `[Event "${tag(tags.chapter)}"]`,
    `[StudyName "${tag(tags.study)}"]`,
    `[ChapterName "${tag(tags.chapter)}"]`,
    `[Orientation "${tags.orientation}"]`,
    `[Language "${tags.language}"]`,
    ...(tags.key ? [`[LessonKey "${tag(tags.key)}"]`] : []),
    ...(tags.quickStart ? ['[Module "quick-start"]'] : []),
    ...(tags.part && tags.part !== DEFAULT_LESSON_PART ? [`[Part "${writeLessonPart(tags.part)}"]`] : []),
    ...(tags.promise ? [`[Promise "${tag(tags.promise)}"]`] : []),
    ...(tags.next ? nextTags(tags.next) : []),
    ...(tags.takeaway ? [`[Takeaway "${tag(tags.takeaway)}"]`] : []),
    ...(fen === STARTING_FEN ? [] : ['[SetUp "1"]', `[FEN "${fen}"]`]),
    ...more.map(([name, value]) => `[${name} "${tag(value)}"]`),
    '[Result "*"]',
  ]
  return lines.join('\n')
}

function turnOf(fen: string): Turn {
  const [, side, , , , number] = fen.split(' ')
  return { number: Number(number), white: side === 'w' }
}

const writeMarkers = (markers: VisualMarkers | null): string[] => [
  ...(markers?.arrows.length ? [`[%cal ${markers.arrows.join(',')}]`] : []),
  ...(markers?.circles.length ? [`[%csl ${markers.circles.join(',')}]`] : []),
]

interface Turn {
  number: number
  white: boolean
}

type Children = Map<string | null, StoredMove[]>

function writeMoves(children: Children, parentId: string | null, turn: Turn, restart: boolean): string {
  const [main, ...variations] = children.get(parentId) ?? []
  if (!main) return ''
  const next: Turn = { number: turn.white ? turn.number : turn.number + 1, white: !turn.white }
  const follow = (move: StoredMove, first: boolean): string => {
    const label = turn.white ? `${turn.number}. ` : first ? `${turn.number}... ` : ''
    const comment = commentOf(move)
    return `${label}${move.san}${comment ? ` {${comment}}` : ''}`
  }
  const rest = (move: StoredMove, afterVariation: boolean) => writeMoves(children, move.id, next, afterVariation || commentOf(move) !== '')
  return [
    follow(main, restart),
    ...variations.map((v) => `(${[follow(v, true), rest(v, false)].filter(Boolean).join(' ')})`),
    rest(main, variations.length > 0),
  ]
    .filter(Boolean)
    .join(' ')
}

function commentOf(move: StoredMove): string {
  const insights = move.coachInsights as { comment?: string; source?: unknown } | null
  const source = parseMoveSource(insights?.source)
  const markers = move.visualMarkers as VisualMarkers | null
  const alternatives = parseMoveAlternatives(move.alternatives)
  return [
    insights?.comment ?? '',
    ...writeMarkers(markers),
    alternatives ? writeAlternativeTags(alternatives) : '',
    move.share === null ? '' : writeShareTag(move.share),
    source ? writeSourceTag(source) : '',
  ]
    .filter(Boolean)
    .join(' ')
}

// Ids sort in the order the import created the rows: the first child is the main line.
function childrenOf(moves: StoredMove[]): Children {
  const children: Children = new Map()
  for (const move of [...moves].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    children.set(move.parentId, [...(children.get(move.parentId) ?? []), move])
  }
  return children
}

function isDefaultPractice(theory: StoredExercise, practice: StoredExercise): boolean {
  if (practice.description !== null || practice.initialFen !== theory.initialFen) return false
  const line = (exercise: StoredExercise): string[] => {
    const children = childrenOf(exercise.moves)
    const out: string[] = []
    let move = children.get(null)?.[0]
    while (move) {
      out.push(`${move.fen} ${canonical(move.visualMarkers)} ${canonical(move.alternatives)} ${move.share}`)
      move = children.get(move.id)?.[0]
    }
    return out
  }
  const main = line(theory)
  return practice.moves.length === main.length && practice.moves.every((m) => m.coachInsights === null) && line(practice).join('|') === main.join('|')
}

// What to play once the line is over, in its three tags.
function nextTags(plan: LessonNext): string[] {
  const { next, reply, otherwise } = writeLessonNext(plan)
  return Object.entries({ Next: next, NextReply: reply, NextElse: otherwise }).flatMap(([name, value]) => (value ? [`[${name} "${tag(value)}"]`] : []))
}

const tag = (value: string): string => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
