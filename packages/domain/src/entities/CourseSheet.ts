// What a course says about itself before the first lesson: the promise, whom it is for and what
// the student takes from it. A person writes it, in a JSON file (content/fichas/<slug>.json for the
// house courses), and it only claims what the lessons teach.
export interface CourseSheet {
  // One sentence: the line under the title, and the text of the link's preview.
  promise: string
  // Whom it is for, without a final period: "Quem nunca jogou xadrez".
  audience: string
  // What the student will be able to do, each starting with a verb.
  outcomes: string[]
  // The line whose last position goes on the cover, from the first move and in English SAN
  // ("1.d4 d5 2.Bf4"); null leaves the choice to the first lesson.
  cover: string | null
  // How often the opponent plays each reply that opens a branch, in percent of the games that get
  // there, among the players the course is for ({ "1...d5": 53 }). Read once, when the course is
  // written: no page asks for it.
  replies: BranchReplies
}

export type BranchReplies = Record<string, number>

export const COURSE_OUTCOMES = 3
const MAX_PROMISE = 90
const MAX_LINE = 90

export type CourseSheetReading = { sheet: CourseSheet; problems: null } | { sheet: null; problems: string[] }

// `raw` is the parsed JSON file.
export function readCourseSheet(raw: unknown): CourseSheetReading {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { sheet: null, problems: ['a ficha não é um objeto JSON'] }
  const { promise, audience, outcomes, cover, replies } = raw as Record<string, unknown>
  const problems = [
    ...lineProblems('promise', promise, MAX_PROMISE),
    ...lineProblems('audience', audience, MAX_LINE),
    ...(Array.isArray(outcomes) && outcomes.length === COURSE_OUTCOMES
      ? outcomes.flatMap((line, i) => lineProblems(`outcomes[${i}]`, line, MAX_LINE))
      : [`outcomes precisa de ${COURSE_OUTCOMES} resultados`]),
    ...(cover === undefined || (typeof cover === 'string' && cover.trim()) ? [] : ['cover, quando existe, é uma linha de lances']),
    ...(replies === undefined || isReplies(replies) ? [] : ['replies, quando existe, diz a porcentagem (1 a 100) de cada resposta']),
  ]
  if (problems.length > 0) return { sheet: null, problems }
  const text = (value: unknown) => (value as string).trim()
  return {
    sheet: { promise: text(promise), audience: text(audience), outcomes: (outcomes as string[]).map(text), cover: cover === undefined ? null : text(cover), replies: isReplies(replies) ? replies : {} },
    problems: null,
  }
}

// Also what is read back from the database, where it is stored as JSON.
export function isReplies(value: unknown): value is BranchReplies {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value).every((share) => typeof share === 'number' && share >= 1 && share <= 100)
}

function lineProblems(field: string, value: unknown, max: number): string[] {
  if (typeof value !== 'string' || !value.trim()) return [`falta ${field}`]
  const text = value.trim()
  if (text.includes('\n')) return [`${field} tem mais de uma linha`]
  // "...e6" is how a lesson writes Black's move; whoever is choosing a course may not read it.
  if (text.includes('...')) return [`${field} tem reticências: escreva o lance sem elas`]
  return text.length > max ? [`${field} tem ${text.length} letras (o limite é ${max})`] : []
}

// "1.d4 d5 2.Bf4" -> ["d4", "d5", "Bf4"].
export const sansOf = (line: string): string[] =>
  line
    .split(/\s+/)
    .map((token) => token.replace(/^\d+\.+/, ''))
    .filter(Boolean)
