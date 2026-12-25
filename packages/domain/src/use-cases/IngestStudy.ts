import { StudyFileError, type IPgnParser, type ParsedChapter, type ParsedNode } from '../services/IPgnParser'
import type { IEngineService, EngineEvaluation } from '../services/IEngineService'
import type { ICoachService, CoachInsight, CoachRequest } from '../services/ICoachService'
import type { IContentRepository, StudyIdentity } from '../repositories/IContentRepository'
import { pathOpeningName, type OpeningStyle } from '../entities/OpeningStyle'
import { DEFAULT_LANGUAGE, type Language } from '../entities/Language'
import { DEFAULT_LESSON_PART } from '../entities/LessonPart'
import { isChallengeTitle } from '../entities/Challenge'
import { branchOf, type LessonLine } from '../entities/LessonBranch'
import type { CardKind, IngestStudyData, IngestLessonData, IngestExerciseData, IngestMoveNode } from '../entities/StudyContent'

export interface IngestOptions {
  openingName?: string
  chapterLimit?: number
  specificChapter?: number
  styleTags?: string[]
  // The study's comments were written or reviewed by a person: store them as they are
  // instead of having the coach model rewrite them.
  useAuthorComments?: boolean
  // A tutorial (e.g. how the pieces move): shown in the catalog like an opening, but its
  // lessons stay out of the spaced-repetition reviews.
  tutorial?: boolean
  // One path of an opening taught in several styles: the family's display name (e.g.
  // "Abertura do Bispo") and the style. Given together; they also name the opening.
  family?: string
  style?: OpeningStyle
  // The course language. Wins over the PGN's [Language] header; without either, Portuguese.
  language?: Language
  // The course of a partner teacher: a new one starts as a paid draft (see IngestStudyData).
  authored?: boolean
  // Replacing an opening's lessons erases the students' progress on them. The import only goes
  // on when this is the exact number of records it would erase.
  eraseProgress?: number
}

// Left in a comment by the lesson-authoring pipeline for everything a person still has to
// check. Content with it must never reach students.
export const REVIEW_MARKER = '[REVISAR'

export class ContentNotReviewedError extends Error {
  constructor(readonly pending: string[]) {
    super(`O estudo ainda tem ${pending.length} trecho(s) marcado(s) com ${REVIEW_MARKER}. Revise-os antes de importar.`)
  }
}

export class ProgressAtRiskError extends Error {
  constructor(readonly openingSlug: string, readonly records: number) {
    super(`Importar de novo "${openingSlug}" apagaria ${records} registro(s) de progresso dos alunos.`)
  }
}

// A lesson and the chapters that belong to it: its cards and, optionally, its own practice.
export interface LessonChapters<T extends { title: string } = ParsedChapter> {
  lesson: T
  cards: { chapter: T; kind: CardKind; title: string }[]
  // Replaces the default practice (replaying the lesson line) with tasks of its own.
  practice?: T
  // The lesson is this series of challenges and nothing else: `lesson` is the first of them, under
  // the title of the lesson.
  challenges?: T[]
}

export class IngestStudy {
  constructor(
    private readonly pgnParser: IPgnParser,
    private readonly engineService: IEngineService,
    private readonly coachService: ICoachService,
    private readonly contentRepo: IContentRepository,
  ) {}

  async execute(pgnString: string, options: IngestOptions = {}): Promise<{ id: string; name: string }> {
    validatePath(options)
    const parsed = this.pgnParser.parseStudy(pgnString)
    const pending = findReviewMarkers(parsed)
    if (pending.length > 0) throw new ContentNotReviewedError(pending)

    const groups = applyFilters(groupLessons(parsed), options)
    if (groups.length === 0) throw new Error('No chapters found after filtering.')
    const mixed = groups.flatMap(lessonProblem)
    if (mixed.length > 0) throw new StudyFileError(mixed)

    const identity = studyIdentity(groups, options)
    const records = await this.contentRepo.countProgress(identity)
    if (records > 0 && options.eraseProgress !== records) throw new ProgressAtRiskError(identity.openingSlug, records)

    // Nobody evaluates or comments a challenge: its answers and reasons come from the rules.
    const lines = groups.filter((g) => !g.challenges)
    const allChapters = lines.flatMap((g) => [g.lesson, ...(g.practice ? [g.practice] : []), ...g.cards.map((c) => c.chapter)])
    const fensToEvaluate = allChapters.flatMap((c) => [c.initialFen, ...collectFens(c.rootNodes)])
    const coachRequests = options.useAuthorComments ? [] : lines.flatMap((g) => coachRequestsFor(g.lesson))

    const [evaluations, coachInsights] = await Promise.all([
      this.engineService.getEvaluationsBatch(fensToEvaluate, 20),
      this.coachService.generateExplanationsBatch(coachRequests, 10),
    ])

    const insights = { ...authorInsights(allChapters), ...coachInsights }
    return this.contentRepo.upsertStudy(buildStudyData(groups, evaluations, insights, options))
  }
}

// Cards are exported as chapters named "<lesson title> | Crítica: ..." or
// "<lesson title> | Armadilha: ...", and a lesson's own practice as
// "<lesson title> | Prática: ...". They attach to the lesson with that title; anything else
// (including a card whose lesson is missing) is a lesson of its own. The chapters named
// "<lesson title> | Desafio N" are a whole lesson, a series of challenges.
export function groupLessons<T extends { title: string }>(chapters: T[]): LessonChapters<T>[] {
  const groups: LessonChapters<T>[] = []
  const byTitle = new Map<string, LessonChapters<T>>()

  for (const chapter of chapters) {
    const separator = chapter.title.lastIndexOf(' | ')
    const lessonTitle = separator >= 0 ? chapter.title.slice(0, separator) : null
    const cardTitle = separator >= 0 ? chapter.title.slice(separator + 3) : ''
    const kind = cardKindOf(cardTitle)
    const owner = lessonTitle ? byTitle.get(lessonTitle) : undefined

    if (lessonTitle && isChallengeTitle(chapter.title)) {
      if (owner) {
        owner.challenges = [...(owner.challenges ?? []), chapter]
        continue
      }
      const series: LessonChapters<T> = { lesson: { ...chapter, title: lessonTitle }, cards: [], challenges: [chapter] }
      groups.push(series)
      byTitle.set(lessonTitle, series)
      continue
    }
    if (owner && kind) {
      owner.cards.push({ chapter, kind, title: cardTitle })
      continue
    }
    if (owner && !owner.practice && /^pr[aá]tica\b/i.test(cardTitle)) {
      owner.practice = chapter
      continue
    }
    const group: LessonChapters<T> = { lesson: chapter, cards: [] }
    groups.push(group)
    byTitle.set(chapter.title, group)
  }
  return groups
}

// A series is played on a screen of its own, which shows nothing else; a lesson played once has no
// practice, and only it ends with a sentence of its own.
function lessonProblem(group: LessonChapters): string[] {
  const { lesson, challenges, cards, practice } = group
  const lines = partOf(group) === 'LINES'
  const lost = (challenges?.slice(1) ?? (lines ? [lesson] : [])).find((chapter) => chapter.takeaway)
  if (lost) return [`capítulo "${lost.title}": [Takeaway] só vale no começo de uma lição que se joga uma vez, nunca numa linha`]
  const planned = [...(challenges ?? (lines ? [] : [lesson])), ...(practice ? [practice] : []), ...cards.map((c) => c.chapter)].find((chapter) => chapter.next)
  if (planned) return [`capítulo "${planned.title}": [Next] só vale na demonstração de uma linha`]
  if (practice && !lines) return [`lição "${lesson.title}": só uma linha tem prática. Fora das linhas a lição se joga uma vez`]
  if (!challenges || (lesson.challenge && cards.length === 0 && !practice)) return []
  return [`lição "${lesson.title}": tem desafios e também demonstração, prática ou cartão. Uma lição de desafios só tem desafios`]
}

function cardKindOf(title: string): CardKind | null {
  if (/^cr[ií]tica\b/i.test(title)) return 'CRITICAL'
  if (/^armadilha\b/i.test(title)) return 'TRAP'
  return null
}

export function findReviewMarkers(chapters: ParsedChapter[]): string[] {
  const found: string[] = []
  const visit = (chapter: ParsedChapter, nodes: ParsedNode[]) => {
    for (const node of nodes) {
      if (node.originalComment.includes(REVIEW_MARKER)) found.push(`${chapter.title}: ${node.san}`)
      visit(chapter, node.children)
    }
  }
  for (const chapter of chapters) {
    if (chapter.intro.includes(REVIEW_MARKER)) found.push(`${chapter.title}: pergunta do cartão`)
    if (chapter.challenge?.after?.includes(REVIEW_MARKER)) found.push(`${chapter.title}: frase depois do acerto`)
    if (chapter.takeaway?.includes(REVIEW_MARKER)) found.push(`${chapter.title}: frase que fica`)
    visit(chapter, chapter.rootNodes)
  }
  return found
}

function validatePath(options: IngestOptions): void {
  if (Boolean(options.family) !== Boolean(options.style)) {
    throw new Error('Um caminho de abertura precisa de família e estilo juntos.')
  }
  if (options.family && options.tutorial) {
    throw new Error('Um tutorial não tem caminhos: importe sem família e estilo.')
  }
}

function applyFilters(groups: LessonChapters[], options: IngestOptions): LessonChapters[] {
  if (options.specificChapter !== undefined && options.specificChapter > 0) {
    const index = options.specificChapter - 1
    return index < groups.length ? [groups[index]] : []
  }
  if (options.chapterLimit !== undefined && options.chapterLimit > 0) {
    return groups.slice(0, options.chapterLimit)
  }
  return groups
}

function collectFens(nodes: ParsedNode[]): string[] {
  return nodes.flatMap((node) => [node.fen, ...collectFens(node.children)])
}

function coachRequestsFor(chapter: ParsedChapter): CoachRequest[] {
  const requests: CoachRequest[] = []
  const visit = (nodes: ParsedNode[]) => {
    for (const node of nodes) {
      if (node.isMainLine) requests.push(buildCoachRequest(node, chapter.studentColor))
      visit(node.children)
    }
  }
  visit(chapter.rootNodes)
  return requests
}

function buildCoachRequest(node: ParsedNode, studentColor: 'WHITE' | 'BLACK'): CoachRequest {
  return {
    id: node.id,
    san: node.san,
    cpChangeTheme: 'Development',
    originalComment: node.originalComment,
    isOpponentResponse: node.player !== studentColor,
    playerColor: studentColor,
    tacticalContext: { pieceMoved: node.pieceMoved, capturedPiece: node.capturedPiece, isCheck: node.isCheck },
  }
}

// The study's own comments, used as they are. Coach output, when there is any, overrides
// them for the nodes it covered.
function authorInsights(chapters: ParsedChapter[]): Record<string, CoachInsight> {
  const insights: Record<string, CoachInsight> = {}
  const visit = (nodes: ParsedNode[]) => {
    for (const node of nodes) {
      if (node.originalComment) insights[node.id] = { comment: node.originalComment, theme: 'Autor' }
      visit(node.children)
    }
  }
  for (const chapter of chapters) visit(chapter.rootNodes)
  return insights
}

function studyIdentity(groups: LessonChapters[], options: IngestOptions): StudyIdentity & Pick<IngestStudyData, 'openingName' | 'language'> {
  const first = groups[0].lesson
  const path = options.family && options.style ? { family: options.family, style: options.style } : null
  const language = options.language ?? first.language ?? DEFAULT_LANGUAGE
  const openingName = path
    ? pathOpeningName(path.family, path.style, language)
    : options.openingName || first.studyName || first.title || 'Unknown Opening'
  return {
    openingName,
    openingSlug: slugify(openingName),
    language,
    family: path ? slugify(path.family) : null,
    style: path?.style ?? null,
  }
}

function buildStudyData(
  groups: LessonChapters[],
  evaluations: Record<string, EngineEvaluation | null>,
  insights: Record<string, CoachInsight>,
  options: IngestOptions,
): IngestStudyData {
  const branches = branchesOf(groups)
  const keys = lessonKeys(groups)
  return {
    ...studyIdentity(groups, options),
    styleTags: options.styleTags ?? [],
    isTutorial: options.tutorial ?? false,
    authored: options.authored ?? false,
    lessons: groups.map((group, i) => buildLesson(group, i, { sourceKey: keys[i], branch: branches[i] }, evaluations, insights)),
  }
}

// The key the PGN gives or, for a new lesson, its title. A given key wins a clash: it names a
// lesson students may already have.
function lessonKeys(groups: LessonChapters[]): string[] {
  const used = new Set(groups.flatMap((g) => g.lesson.sourceKey ?? []))
  return groups.map(({ lesson }) => {
    if (lesson.sourceKey) return lesson.sourceKey
    const base = slugify(lesson.title) || 'licao'
    let key = base
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`
    used.add(key)
    return key
  })
}

// Only the lines make branches: a model game or a position of the middlegame says nothing about where
// the opponent leaves the opening.
function branchesOf(groups: LessonChapters[]): (string | null)[] {
  const lines = groups.filter((g) => partOf(g) === 'LINES')
  const branches = branchOf(lines.map((g) => (g.challenges ? { initialFen: g.lesson.initialFen, sans: [] } : lessonLine(g.lesson))))
  return groups.map((g) => branches[lines.indexOf(g)] ?? null)
}

const partOf = ({ lesson }: LessonChapters) => lesson.part ?? DEFAULT_LESSON_PART

// Follows the moves marked as main line; variations inside a lesson never make branches.
function lessonLine(chapter: ParsedChapter): LessonLine {
  const sans: string[] = []
  let next = chapter.rootNodes.find((n) => n.isMainLine) ?? chapter.rootNodes[0]
  while (next) {
    sans.push(next.san)
    next = next.children.find((n) => n.isMainLine) ?? next.children[0]
  }
  return { initialFen: chapter.initialFen, sans }
}

function buildLesson(
  group: LessonChapters,
  index: number,
  { sourceKey, branch }: Pick<IngestLessonData, 'sourceKey' | 'branch'>,
  evaluations: Record<string, EngineEvaluation | null>,
  insights: Record<string, CoachInsight>,
): IngestLessonData {
  const { lesson } = group
  return {
    sourceKey,
    title: lesson.title,
    order: index + 1,
    branch,
    quickStart: lesson.quickStart ?? false,
    part: partOf(group),
    promise: lesson.promise,
    next: lesson.next,
    initialFen: lesson.initialFen,
    exercises: group.challenges ? [buildSeries(lesson, group.challenges)] : [
      buildExercise(lesson, `${lesson.title} - Theory`, 'THEORY', null, evaluations, insights),
      group.practice
        ? buildTaskPractice(group.practice, `${lesson.title} - Practice`, evaluations, insights)
        : // Said at the end of a lesson that is played once, as in a series.
          { ...buildExercise(lesson, `${lesson.title} - Practice`, 'PRACTICE', null, evaluations, insights), description: lesson.takeaway ?? null },
      ...group.cards.map((card) => buildExercise(card.chapter, card.title, 'PRACTICE', card.kind, evaluations, insights)),
    ],
  }
}

// One exercise for the whole series: the lesson is done, and scored, once, at the end.
function buildSeries(lesson: ParsedChapter, chapters: ParsedChapter[]): IngestExerciseData {
  return {
    title: `${lesson.title} - Practice`,
    type: 'PRACTICE',
    cardKind: null,
    // Said at the end, since a series has no introduction of its own.
    description: lesson.takeaway ?? null,
    initialFen: lesson.initialFen,
    moves: [],
    challenges: chapters.flatMap((chapter) => chapter.challenge ?? []),
  }
}

function buildExercise(
  chapter: ParsedChapter,
  title: string,
  type: 'THEORY' | 'PRACTICE',
  cardKind: CardKind | null,
  evaluations: Record<string, EngineEvaluation | null>,
  insights: Record<string, CoachInsight>,
): IngestExerciseData {
  // The main practice replays the line without comments (they would give the moves away);
  // a card keeps them, since each one is shown only after the move it explains.
  const withComments = type === 'THEORY' || cardKind !== null
  return {
    title,
    type,
    cardKind,
    description: cardKind ? chapter.intro || null : null,
    initialFen: chapter.initialFen,
    moves: buildMoveNodes(chapter.rootNodes, chapter.studentColor, evaluations, insights, type === 'PRACTICE', withComments),
  }
}

// A practice chapter of its own is a set of tasks, not a line to replay: every variation is
// another accepted answer, the intro is the first instruction, and the comments carry the
// feedback and the next instruction (each shown only after the move it follows).
function buildTaskPractice(
  chapter: ParsedChapter,
  title: string,
  evaluations: Record<string, EngineEvaluation | null>,
  insights: Record<string, CoachInsight>,
): IngestExerciseData {
  return {
    title,
    type: 'PRACTICE',
    cardKind: null,
    description: chapter.intro || null,
    initialFen: chapter.initialFen,
    moves: buildMoveNodes(chapter.rootNodes, chapter.studentColor, evaluations, insights, false, true),
  }
}

function buildMoveNodes(
  nodes: ParsedNode[],
  studentColor: 'WHITE' | 'BLACK',
  evaluations: Record<string, EngineEvaluation | null>,
  insights: Record<string, CoachInsight>,
  mainLineOnly: boolean,
  withComments: boolean,
): IngestMoveNode[] {
  return nodes
    .filter((node) => !mainLineOnly || node.isMainLine)
    .map((node) => ({
      san: node.san,
      fen: node.fen,
      isOpponentResponse: node.player !== studentColor,
      absoluteCp: evaluations[node.fen]?.cp ?? null,
      complexity: evaluations[node.fen]?.complexity ?? null,
      coachInsights: withComments ? withSource(insights[node.id] ?? null, node) : null,
      visualMarkers: node.visualMarkers,
      alternatives: node.player === studentColor ? (node.alternatives ?? null) : null,
      share: node.share ?? null,
      children: buildMoveNodes(node.children, studentColor, evaluations, insights, mainLineOnly, withComments),
    }))
}

// The video stays with the move whoever wrote its comment.
function withSource(insight: CoachInsight | null, { source }: ParsedNode): IngestMoveNode['coachInsights'] {
  return source ? { ...(insight ?? { comment: '', theme: 'Autor' }), source } : insight
}

function slugify(text: string): string {
  return text.toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    // "Bishop's Opening" is bishops-opening, not bishop-s-opening.
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
}
