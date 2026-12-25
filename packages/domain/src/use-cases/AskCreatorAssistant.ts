import {
  ASSISTANT_QUESTIONS_PER_DAY,
  ASSISTANT_QUESTIONS_PER_MONTH,
  ASSISTANT_RETRY_MIN_MS,
  ASSISTANT_TIME_LIMIT_MS,
  LOST_CALL_COST_MICROS,
  assistantIsOn,
  assistantMonth,
  boardKey,
  mergeExcerpts,
  moveLabel,
  originOf,
  priceOf,
  questionBoard,
  BEST_MAX_PRICE,
  type AnswerProblem,
  type AssistantAnswer,
  type AssistantDraft,
  type AssistantFacts,
  type AssistantPreview,
  type AssistantSettings,
  type AssistantSource,
  type EngineNote,
  type FoundExcerpt,
  type Side,
} from '../entities/CourseAssistant'
import { assistantPhrases, balanceText, verdictText } from '../entities/AssistantPhrases'
import { foldText, inEnglishLetters, namesMove } from '../entities/ChessText'
import { findSpeech } from '../entities/LectureSpeech'
import { videoMinute } from '../entities/MoveSource'
import type { Language } from '../entities/Language'
import { metricsDay } from '../metrics/ProductEvent'
import type { IAssistantUsageRepository } from '../repositories/IAssistantUsageRepository'
import type { ILessonMaterialRepository } from '../repositories/ILessonMaterialRepository'
import type { IAnswerChecker } from '../services/IAnswerChecker'
import type { ICreatorAssistant } from '../services/ICreatorAssistant'
import type { IPositionReader } from '../services/IPositionReader'

export interface AskAssistantInput {
  studentId: string
  course: string
  lessonId: string
  // Where the lesson starts (null: the initial position) and the moves up to the question.
  startFen: string | null
  moves: string[]
  question: string
  // The side the student plays.
  student: Side
  language: Language
  teacherNames: string[]
  quick?: EngineNote | null
}

export type AskAssistantResult =
  | { status: 'off' }
  | { status: 'bad_position' }
  | { status: 'limit'; text: string }
  | { status: 'answered'; answer: AssistantAnswer }

export interface AskAssistantPorts {
  reader: IPositionReader
  writer: ICreatorAssistant
  checker: IAnswerChecker
  material: ILessonMaterialRepository
  usage: IAssistantUsageRepository
}

type Sources = AssistantDraft['sources']

interface Written {
  // The draft that passed; null when none did.
  approved: AssistantDraft | null
  // Sources of a held draft that passed their own check; null when no draft came at all.
  proven: Sources | null
  barredRules: string[]
  costMicros: number
}

// Facts (code) -> text (model) -> check (code) -> once more with the reasons -> or the safe answer
// written by code.
export class AskCreatorAssistant {
  constructor(
    private readonly ports: AskAssistantPorts,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: AskAssistantInput, onPreview?: (preview: AssistantPreview) => void): Promise<AskAssistantResult> {
    const { reader, usage } = this.ports
    const startedAt = this.now()
    const settings = await usage.settings(input.course)
    const spent = settings?.enabled ? await usage.spentInMonth(input.course, assistantMonth(startedAt)) : 0
    if (!settings || !assistantIsOn(settings, spent)) return { status: 'off' }
    const game = reader.replay(input.startFen, input.moves)
    if (!game) return { status: 'bad_position' }

    const day = metricsDay(startedAt)
    const allowance = await usage.consume(input.studentId, day, { perDay: ASSISTANT_QUESTIONS_PER_DAY, perMonth: ASSISTANT_QUESTIONS_PER_MONTH })
    const phrases = assistantPhrases(input.language)
    if (allowance !== 'allowed') return { status: 'limit', text: allowance === 'day_limit' ? phrases.dayLimit : phrases.monthLimit }

    const facts = await this.gather(input, game)
    onPreview?.(this.preview(facts, input.language))
    const written = await this.write(facts, input, settings, startedAt)
    const answer = written.approved ? this.assemble(written.approved, facts, input.language) : this.safeAnswer(facts, written.proven, input.language)

    await usage.record({
      course: input.course,
      lessonId: input.lessonId,
      day,
      fen: questionBoard(facts),
      question: input.question,
      origin: answer.refusal === 'none' ? answer.origin : 'refused',
      excerptIds: answer.refusal === 'none' ? (written.approved?.sources ?? written.proven ?? []).map((source) => excerptOf(facts, source.excerpt).excerpt.id) : [],
      barredRules: written.barredRules,
      durationMs: this.now().getTime() - startedAt.getTime(),
      costMicros: written.costMicros,
    })
    return { status: 'answered', answer }
  }

  private async gather(input: AskAssistantInput, game: AssistantFacts['game']): Promise<AssistantFacts> {
    const { reader, material } = this.ports
    const { question, student, language, course, lessonId } = input
    const fen = questionBoard({ game })
    const mentioned = reader.mentioned({ question, game, student, language })
    const [{ notes, popular }, { byBoard, byWords }] = await Promise.all([
      material.positionNotes(lessonId, fen, reader.boardsToMeasure(game, mentioned.moves)),
      material.findExcerpts({ course, question, fen }),
    ])
    return reader.facts({
      question,
      game,
      student,
      language,
      mentioned: mentioned.moves,
      illegal: mentioned.illegal,
      notes,
      quick: notes.has(boardKey(fen)) ? null : (input.quick ?? null),
      popular,
      excerpts: mergeExcerpts(byBoard, byWords),
    })
  }

  private async write(facts: AssistantFacts, input: AskAssistantInput, settings: AssistantSettings, startedAt: Date): Promise<Written> {
    const written: Written = { approved: null, proven: null, barredRules: [], costMicros: 0 }
    let revision: { draft: AssistantDraft; problems: AnswerProblem[] } | undefined
    for (let attempt = 0; attempt < 2; attempt++) {
      const timeoutMs = ASSISTANT_TIME_LIMIT_MS - (this.now().getTime() - startedAt.getTime())
      if (timeoutMs < ASSISTANT_RETRY_MIN_MS) break
      let draft: AssistantDraft | null
      try {
        const result = await this.ports.writer.write({ instructionsVersion: settings.instructionsVersion, language: input.language, facts: facts.text, revision, timeoutMs })
        written.costMicros += result.costMicros
        draft = result.draft
      } catch {
        // Late or unreachable: the student gets the safe answer now, not an error.
        written.costMicros += LOST_CALL_COST_MICROS
        written.barredRules.push('no_answer')
        break
      }
      if (!draft) {
        written.barredRules.push('broken')
        break
      }
      const problems = this.ports.checker.check(draft, facts, { language: input.language, names: input.teacherNames })
      if (problems.length === 0) return { ...written, approved: draft }
      written.barredRules.push(...problems.map((problem) => problem.rule))
      written.proven = problems.some((problem) => problem.rule === 'source') ? (written.proven ?? []) : draft.sources
      revision = { draft, problems }
    }
    return written
  }

  private preview(facts: AssistantFacts, language: Language): AssistantPreview {
    const phrases = assistantPhrases(language)
    const named = facts.judged.find((move) => priceOf(move) > BEST_MAX_PRICE) ?? facts.judged[0]
    if (named) {
      const text = priceOf(named) > BEST_MAX_PRICE ? `${phrases.judged(named.label, verdictText(named, language))} ${phrases.prefers(moveLabel(named.fen, named.best.san[0]))}` : phrases.agrees(named.label)
      return { text, arrow: named.when === 'now' ? this.ports.reader.arrow(named.best.san[0], facts, '') : null }
    }
    const best = facts.best[0]
    return best
      ? { text: phrases.prefers(moveLabel(questionBoard(facts), best.san[0])), arrow: this.ports.reader.arrow(best.san[0], facts, '') }
      : { text: phrases.searching, arrow: null }
  }

  private assemble(draft: AssistantDraft, facts: AssistantFacts, language: Language): AssistantAnswer {
    if (draft.refusal !== 'none') {
      return { text: assistantPhrases(language).refusals[draft.refusal], origin: 'engine', quick: false, refusal: draft.refusal, source: null, arrow: null, line: null, author: 'model' }
    }
    const { reader } = this.ports
    const text = inEnglishLetters(draft.answer).trim()
    const origin = originOf(draft, facts)
    const mainMove = draft.moves.map((move) => inEnglishLetters(move))[0]
    const arrow = mainMove ? reader.arrow(mainMove, facts, text) : null
    // "The class talks about this" only for the move of the question, or the one the answer draws.
    const subject = facts.mentioned.length > 0 ? facts.mentioned.map((move) => move.san) : arrow ? [arrow.san] : []
    const sources = draft.sources.map((source) => sourceOf(facts, source, { subject, answer: text, general: origin === 'general' }))
    return {
      text,
      origin,
      quick: facts.quick && (origin === 'engine' || origin === 'both'),
      refusal: 'none',
      source: sources.find((source) => source.same) ?? sources[0] ?? null,
      arrow,
      line: origin === 'general' ? null : reader.line(facts, mainMove),
      author: 'model',
    }
  }

  // No model here: only what code knows for sure.
  private safeAnswer(facts: AssistantFacts, proven: Sources | null, language: Language): AssistantAnswer {
    const { reader } = this.ports
    const phrases = assistantPhrases(language)
    const board = questionBoard(facts)
    const [named, best] = [facts.judged[0], facts.best[0]]
    // A line of one move is the move already said.
    const continued = (moves: string, san: string[]) => (san.length > 1 ? [phrases.line(moves)] : [])
    const sentences: string[] = proven ? [] : [phrases.notWritten]
    if (named) {
      const line = reader.numbered(named.fen, named.line.san.slice(0, 5))
      const worse = priceOf(named) > BEST_MAX_PRICE
      if (worse) sentences.push(phrases.prefers(moveLabel(named.fen, named.best.san[0])), phrases.judged(named.label, verdictText(named, language)), phrases.lineWith(line, balanceText(named.line.cp, language)))
      else sentences.push(phrases.agrees(named.label), ...continued(line, named.line.san))
    } else if (best && facts.concept) sentences.push(phrases.onlyThisMove(moveLabel(board, best.san[0])))
    else if (best) sentences.push(phrases.prefers(moveLabel(board, best.san[0])), ...continued(reader.numbered(board, best.san.slice(0, 5)), best.san))
    for (const move of facts.illegal) sentences.push(phrases.impossible(move))

    const first = proven?.[0]
    const source = first ? sourceOf(facts, first, { subject: facts.mentioned.map((move) => move.san), answer: '', general: false }) : null
    if (source) sentences.push(source.same ? phrases.sameSubject : phrases.closest)
    // Only with both searches empty: anything found and unused is not the same as nothing there.
    else if (facts.excerpts.length === 0) sentences.push(phrases.notFound)

    const arrowMove = named ? (named.when === 'now' ? named.best.san[0] : null) : best?.san[0]
    return {
      text: sentences.join(' '),
      origin: source ? (named || best ? 'both' : 'lecture') : 'engine',
      quick: facts.quick,
      refusal: 'none',
      source,
      arrow: arrowMove ? reader.arrow(arrowMove, facts, '') : null,
      line: reader.line(facts),
      author: 'code',
    }
  }
}

const excerptOf = (facts: AssistantFacts, number: number): FoundExcerpt => facts.excerpts[number - 1]

function sourceOf(
  facts: AssistantFacts,
  { excerpt: number, proof }: Sources[number],
  about: { subject: string[]; answer: string; general: boolean },
): AssistantSource {
  const found = excerptOf(facts, number)
  const { second, quote } = findSpeech(found.excerpt, proof)
  return { title: found.excerpt.title, url: atSecond(found.excerpt.url, second), second, minute: videoMinute(second), quote, same: !about.general && isSameSubject(found, about.subject, about.answer) }
}

const OTHER_POSITION = /\b(?:outras? posic\w+|posic\w+ parecidas?|another position|(?:different|similar) position|otras? posicion\w*|posicion\w* (?:parecidas?|similar(?:es)?))\b/

// Same board, or the same move; and never against an answer that says it is another position.
export function isSameSubject({ match, excerpt }: Pick<FoundExcerpt, 'match'> & { excerpt: { text: string } }, subject: readonly string[], answer: string): boolean {
  if (match === 'same') return true
  if (OTHER_POSITION.test(foldText(answer))) return false
  return subject.some((san) => namesMove(excerpt.text, san))
}

function atSecond(url: string, second: number): string {
  const [page, query = ''] = url.split('?')
  const kept = query.split('&').filter((part) => part && !part.startsWith('t='))
  return `${page}?${[...kept, `t=${second}s`].join('&')}`
}
