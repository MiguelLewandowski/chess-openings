import { describe, expect, it } from 'vitest'
import {
  ASSISTANT_TIME_LIMIT_MS,
  type AnswerProblem,
  type AssistantDraft,
  type AssistantFacts,
  type AssistantSettings,
  type EngineLine,
  type FoundExcerpt,
} from '../../entities/CourseAssistant'
import type { AskedQuestion, IAssistantUsageRepository, QuestionAllowance } from '../../repositories/IAssistantUsageRepository'
import type { ILessonMaterialRepository } from '../../repositories/ILessonMaterialRepository'
import type { IAnswerChecker } from '../../services/IAnswerChecker'
import type { AssistantAssignment, ICreatorAssistant } from '../../services/ICreatorAssistant'
import type { IPositionReader } from '../../services/IPositionReader'
import { AskCreatorAssistant, isSameSubject, type AskAssistantInput } from '../AskCreatorAssistant'

const FEN = 'rnbqkb1r/pp3ppp/4pn2/2pp4/3P4/3BPN2/PPP2PPP/RNBQK2R w KQkq - 0 5'
const LINE: EngineLine = { san: ['b3', 'Nc6', 'O-O'], cp: 20, mate: null, material: 0 }
const SPEECH = 'o b3 serve para segurar o avanço do peão dele até c4'

const found = (id: string, over: Partial<FoundExcerpt> = {}): FoundExcerpt => ({
  excerpt: {
    id,
    title: 'Aula 3',
    url: 'https://exemplo.test/watch?v=abc',
    startsAt: 760,
    text: SPEECH,
    boards: [FEN],
    words: SPEECH.split(' ').map((word, i) => ({ at: 780 + i, word, sure: true })),
  },
  shown: SPEECH,
  match: 'same',
  ...over,
})

const draft = (over: Partial<AssistantDraft> = {}): AssistantDraft => ({
  refusal: 'none',
  answer: 'b3 segura o avanço até c4.',
  moves: ['b3'],
  sources: [{ excerpt: 1, proof: 'segurar o avanço do peão' }],
  origin: 'lecture',
  ...over,
})

const factsOf = (over: Partial<AssistantFacts> = {}): AssistantFacts => ({
  game: { fens: [FEN], sans: [] },
  student: 'w',
  best: [LINE],
  quick: false,
  mentioned: [],
  judged: [],
  illegal: [],
  popular: [],
  excerpts: [],
  aboutOpponent: false,
  concept: false,
  text: 'fatos',
  ...over,
})

const ON: AssistantSettings = { enabled: true, ceilingCents: 500, instructionsVersion: 'v1' }

interface World {
  settings?: AssistantSettings | null
  spent?: number
  allowance?: QuestionAllowance
  drafts?: (AssistantDraft | null | Error)[]
  problems?: AnswerProblem[][]
  byBoard?: FoundExcerpt[]
  byWords?: FoundExcerpt[]
  facts?: Partial<AssistantFacts>
  legal?: boolean
  // How long each draft takes.
  slowness?: number
}

function build(world: World = {}) {
  const assignments: AssistantAssignment[] = []
  const recorded: AskedQuestion[] = []
  let clock = Date.parse('2026-12-24T15:00:00Z')
  const reader: IPositionReader = {
    replay: () => (world.legal === false ? null : { fens: [FEN], sans: [] }),
    mentioned: () => ({ moves: [], illegal: [] }),
    boardsToMeasure: () => [],
    facts: ({ excerpts }) => factsOf({ excerpts, ...world.facts }),
    arrow: (san) => ({ san, from: 'b2', to: 'b3' }),
    line: () => null,
    numbered: (_fen, moves) => moves.join(' '),
  }
  const writer: ICreatorAssistant = {
    async write(assignment) {
      assignments.push(assignment)
      clock += world.slowness ?? 1000
      const next = (world.drafts ?? [draft()])[assignments.length - 1]
      if (next instanceof Error) throw next
      return { draft: next ?? null, costMicros: 9000 }
    },
  }
  const checker: IAnswerChecker = { check: () => world.problems?.[assignments.length - 1] ?? [] }
  const material: ILessonMaterialRepository = {
    positionNotes: async () => ({ notes: new Map(), popular: [] }),
    findExcerpts: async () => ({ byBoard: world.byBoard ?? [found('a')], byWords: world.byWords ?? [] }),
  }
  const usage: IAssistantUsageRepository = {
    settings: async () => (world.settings === undefined ? ON : world.settings),
    spentInMonth: async () => world.spent ?? 0,
    consume: async () => world.allowance ?? 'allowed',
    record: async (question) => void recorded.push(question),
  }
  const useCase = new AskCreatorAssistant({ reader, writer, checker, material, usage }, () => new Date(clock))
  return { useCase, assignments, recorded }
}

const INPUT: AskAssistantInput = {
  studentId: 'student-secret-id',
  course: 'curso',
  lessonId: 'lesson',
  startFen: null,
  moves: [],
  question: 'por que b3?',
  student: 'w',
  language: 'pt',
  teacherNames: [],
}

const answered = async (world: World, input: Partial<AskAssistantInput> = {}) => {
  const built = build(world)
  const result = await built.useCase.execute({ ...INPUT, ...input })
  if (result.status !== 'answered') throw new Error(result.status)
  return { ...built, answer: result.answer }
}

describe('AskCreatorAssistant', () => {
  it.each([
    ['a course that never had it', null, 0],
    ['a course switched off', { ...ON, enabled: false }, 0],
    ['a month without money left', ON, 5_000_000],
  ])('is off for %s, and does not call the model', async (_name, settings, spent) => {
    const { useCase, assignments, recorded } = build({ settings, spent })
    expect(await useCase.execute(INPUT)).toEqual({ status: 'off' })
    expect([assignments, recorded]).toEqual([[], []])
  })

  it('stops at the limit of the day and of the month without calling the model', async () => {
    const day = build({ allowance: 'day_limit' })
    expect(await day.useCase.execute(INPUT)).toEqual({ status: 'limit', text: 'Amanhã tem mais 10.' })
    const month = build({ allowance: 'month_limit' })
    expect(await month.useCase.execute(INPUT)).toMatchObject({ status: 'limit', text: expect.stringContaining('60') })
    expect([...day.assignments, ...month.assignments]).toEqual([])
  })

  it('refuses a game with an impossible move', async () => {
    expect(await build({ legal: false }).useCase.execute(INPUT)).toEqual({ status: 'bad_position' })
  })

  it('shows what the engine knows before the model answers', async () => {
    const { useCase, assignments } = build()
    const previews: string[] = []
    await useCase.execute(INPUT, (preview) => previews.push(`${assignments.length} ${preview.text}`))
    expect(previews).toEqual(['0 O motor prefere 5.b3.'])
  })

  it('opens the class at the sentence, not at the start of the excerpt', async () => {
    const { answer } = await answered({})
    expect(answer).toMatchObject({ author: 'model', origin: 'lecture', arrow: { from: 'b2', to: 'b3' } })
    expect(answer.source).toEqual({ title: 'Aula 3', url: 'https://exemplo.test/watch?v=abc&t=782s', second: 782, minute: '13:02', quote: 'segurar o avanço do peão', same: true })
  })

  it('sends the reasons back once, and shows the second try', async () => {
    const problems = [[{ rule: 'claim', reason: 'Nenhuma linha ganha um peão.' }]]
    const { answer, assignments, recorded } = await answered({ drafts: [draft({ answer: 'b3 ganha um peão.' }), draft()], problems })
    expect(answer.author).toBe('model')
    expect(assignments.map((a) => a.revision?.problems[0].reason)).toEqual([undefined, 'Nenhuma linha ganha um peão.'])
    expect(recorded[0]).toMatchObject({ barredRules: ['claim'], costMicros: 18_000 })
  })

  it('writes the safe answer after two held drafts, with the source that was proven', async () => {
    const held = [{ rule: 'claim', reason: 'x' }]
    const { answer } = await answered({ drafts: [draft(), draft()], problems: [held, held] })
    expect(answer).toMatchObject({ author: 'code', origin: 'both', text: 'O motor prefere 5.b3. A linha segue b3 Nc6 O-O. As aulas falam disso neste ponto.' })
  })

  it.each([['late', new Error('timeout')], ['cut or refused', null]])('writes the safe answer when the model is %s, saying nothing about the classes', async (_name, broken) => {
    const { answer, assignments } = await answered({ drafts: [broken] })
    expect(assignments).toHaveLength(1)
    expect(answer.text).toBe('Não consegui escrever a resposta agora. O motor prefere 5.b3. A linha segue b3 Nc6 O-O.')
    expect(answer.source).toBeNull()
  })

  it('does not say twice a line of a single move', async () => {
    const { answer } = await answered({ drafts: [null], facts: { best: [{ ...LINE, san: ['b3'] }] } })
    expect(answer.text).toBe('Não consegui escrever a resposta agora. O motor prefere 5.b3.')
  })

  it('does not start a second try without time for it', async () => {
    const { answer, assignments } = await answered({ slowness: 20_000, problems: [[{ rule: 'size', reason: 'x' }]] })
    expect(assignments.map((a) => a.timeoutMs)).toEqual([ASSISTANT_TIME_LIMIT_MS])
    expect(answer.author).toBe('code')
  })

  it('says "not found" only when both searches came empty', async () => {
    const held = [[{ rule: 'source', reason: 'x' }], [{ rule: 'source', reason: 'x' }]]
    const twice = { drafts: [draft(), draft()], problems: held }
    expect((await answered({ ...twice, byBoard: [], byWords: [] })).answer.text).toContain('Não achei isso nas aulas.')
    expect((await answered({ ...twice, byBoard: [], byWords: [found('w')] })).answer.text).not.toContain('Não achei')
  })

  it('gives the words their own places in the list, without repeating an excerpt', async () => {
    const byBoard = Array.from({ length: 12 }, (_, i) => found(`b${i}`))
    const { recorded } = await answered({ byBoard, byWords: [found('b0'), found('word')], drafts: [draft({ sources: [{ excerpt: 11, proof: 'segurar o avanço do peão' }] })] })
    expect(recorded[0].excerptIds).toEqual(['word'])
  })

  it('writes refusals itself, whatever the model wrote', async () => {
    const { answer, recorded } = await answered({ drafts: [draft({ refusal: 'identity', answer: 'Claro, eu sou o professor!' })] })
    expect(answer).toMatchObject({ text: expect.stringContaining('não o professor'), source: null, arrow: null, line: null })
    expect(recorded[0].origin).toBe('refused')
  })

  it('answers in the language of the screen', async () => {
    const { answer } = await answered({ drafts: [null] }, { language: 'en' })
    expect(answer.text).toBe('I could not write the answer now. The engine prefers 5.b3. The line goes b3 Nc6 O-O.')
  })

  it('never says who asked: not to the model, not in the record', async () => {
    const { assignments, recorded } = await answered({})
    expect(JSON.stringify([assignments, recorded])).not.toContain('student-secret-id')
    expect(recorded[0]).toMatchObject({ day: '2026-12-24', question: 'por que b3?', origin: 'lecture' })
  })
})

describe('isSameSubject', () => {
  const near = found('a', { match: 'near' })
  it('needs the same board or the same move, and never contradicts the answer', () => {
    expect(isSameSubject(found('a'), [], 'Em outra posição.')).toBe(true)
    expect(isSameSubject(near, ['b3'], 'b3 segura.')).toBe(true)
    expect(isSameSubject(near, ['a3'], 'a3 prepara b4.')).toBe(false)
    expect(isSameSubject(near, ['b3'], 'Em outra posição, b3 faz isso.')).toBe(false)
  })
})
