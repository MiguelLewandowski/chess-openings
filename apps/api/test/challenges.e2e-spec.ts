import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, StudyFileError, type Challenge, type IContentRepository, type IngestStudyData, type LessonDetail } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { applyInPlaceUpdate, isEmptyPlan, loadStoredOpening, planInPlaceUpdate } from '../src/infrastructure/repositories/content-in-place'

const EXAMPLE = readFileSync(resolve(__dirname, 'fixtures/desafios.pgn'), 'utf8').replace(/\r\n/g, '\n')
const parser = new PgnParserService()
const engine = { getEvaluationsBatch: async () => ({}) }
const coach = { generateExplanationsBatch: async () => ({}) }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(parser, engine, coach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

function challenge(fen: string, tags: Record<string, string>, body: string, title = 'Lição | Desafio 1'): string {
  const lines = Object.entries(tags).map(([name, value]) => `[${name} "${value}"]\n`)
  return `[Event "${title}"]\n[ChapterName "${title}"]\n[SetUp "1"]\n[FEN "${fen}"]\n${lines.join('')}\n${body} *\n`
}

function read(fen: string, tags: Record<string, string>, body = '{Faça o que se pede.}'): Challenge {
  return parser.parseStudy(challenge(fen, tags, body))[0].challenge!
}

function problemsOf(pgn: string): string[] {
  try {
    parser.parseStudy(pgn)
  } catch (error) {
    if (error instanceof StudyFileError) return error.problems
    throw error
  }
  return []
}

const CORRIDOR = '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w - - 0 1'

describe('reading challenges', () => {
  it('finds the right answers by the rules of chess', () => {
    const [mate, verdict, capture, play] = parser.parseStudy(EXAMPLE).map((chapter) => chapter.challenge!)
    expect(mate).toEqual({
      kind: 'move',
      fen: CORRIDOR,
      side: 'WHITE',
      ask: 'O rei preto está preso atrás dos peões. Dê o mate.',
      marks: { arrows: ['Ga1a8'], circles: ['Gg8'] },
      after: 'O rei ficou preso atrás dos próprios peões.',
      rule: 'mate',
      accept: ['Ra8#', 'Rd8#'],
      misses: { Rd7: 'A torre avançou, mas não ataca o rei.' },
    })
    expect(verdict).toMatchObject({ kind: 'verdict', move: 'Rd8+', choices: ['mate', 'check'] })
    expect(capture).toMatchObject({ kind: 'move', accept: ['Rxb7'] })
    expect(play).toMatchObject({ kind: 'play', goal: 'mate', limit: 15, rival: 'defends' })
  })

  it('leaves out a capture that loses more than it takes, and keeps one that comes out ahead', () => {
    // The queen can take the pawn b7 (the king takes back) or the loose knight on h5.
    expect(read('k7/1p6/8/1Q5n/8/8/8/K7 w - - 0 1', { Challenge: 'move', Accept: 'safe-capture' })).toMatchObject({ accept: ['Qxh5'] })
  })

  it('tells the three ways out of a check apart', () => {
    // The rook on e8 checks: the king steps aside, the bishop gets in the way, the rook takes it.
const fen = 'R3r2k/8/8/8/8/8/3B4/4K3 w - - 0 1'
    const by = (Accept: string) => (read(fen, { Challenge: 'move', Accept }) as { accept: string[] }).accept
    expect(by('capture')).toEqual(['Rxe8+'])
    expect(by('block')).toEqual(['Be3'])
    expect(by('flee').sort()).toEqual(['Kd1', 'Kf1', 'Kf2'])
  })

  it('finds squares: where the king goes, what a piece attacks, what hangs, who gives check', () => {
    const squares = (fen: string, Accept: string) => (read(fen, { Challenge: 'squares', Accept }) as { squares: string[] }).squares
    expect(squares('7k/8/8/8/8/8/r7/7K w - - 0 1', 'king-flights')).toEqual(['g1'])
    expect(squares('7k/8/8/8/8/8/5P2/K6N w - - 0 1', 'attacked-by:h1')).toEqual(['g3'])
    expect(squares('7k/8/8/3n4/8/8/8/K2R4 w - - 0 1', 'hanging')).toEqual(['d5'])
    expect(squares('4r2k/8/8/8/8/8/8/4K3 w - - 0 1', 'checker')).toEqual(['e8'])
    expect(squares('4r2k/8/8/8/8/8/8/4K3 w - - 0 1', 'e4, d4')).toEqual(['d4', 'e4'])
  })

  it('takes the moves the author wrote, with the known mistakes', () => {
    const written = read(CORRIDOR, { Challenge: 'move' }, '{Avance uma torre.} 1. Rd7 (1. Ra7) (1. h3? {O peão não é torre.})')
    expect(written).toMatchObject({ rule: null, accept: ['Rd7', 'Ra7'], misses: { h3: 'O peão não é torre.' } })
  })
})

// Written by `pnpm lessons:challenges <pasta> --pgn`, whose test keeps the two files up to date.
describe('a course converted from its JSON files', () => {
  const fixture = (name: string) => readFileSync(resolve(__dirname, 'fixtures', name), 'utf8')

  it('gives the answers the check worked out before the import', async () => {
    const expected = JSON.parse(fixture('curso-de-desafios.respostas.json')) as Record<string, unknown>[]
    const { lessons, openingName } = await parse(fixture('curso-de-desafios.pgn'))
    expect(openingName).toBe('Curso de exemplo')
    expect(lessons.map(({ title, promise, sourceKey }) => ({ title, promise, sourceKey }))).toEqual([
      { title: 'O mate do corredor', promise: 'Dar o mate na última fileira.', sourceKey: 'exemplo-mate-do-corredor' },
      { title: 'As casas do rei', promise: 'Ver para onde o rei pode ir.', sourceKey: 'exemplo-casas-do-rei' },
    ])
    const read = lessons.flatMap((lesson) => lesson.exercises.flatMap((exercise) => (exercise.challenges ?? []).map((one) => ({ lesson: lesson.title, ...one }))))
    expect(read.map((one) => (one.kind === 'move' ? { ...one, accept: [...one.accept].sort() } : one))).toEqual(expected.map((one) => expect.objectContaining(one)))
    expect(lessons.map((lesson) => lesson.exercises.map((exercise) => exercise.description))).toEqual([
      ['Um rei preso atrás dos próprios peões leva mate na última fileira.'],
      ['Antes de mover o rei, olhe quais casas a outra cor ataca.'],
    ])
    expect(read[0]).toMatchObject({ after: 'O rei ficou "preso" atrás dos próprios peões.', marks: { arrows: ['Ga1a8', 'Gd1d8'], circles: ['Gg8'] } })
    expect(read.filter((one) => one.side === 'BLACK')).toHaveLength(3)
  })
})

describe('what stops the import', () => {
  const mate = { Challenge: 'move', Accept: 'mate' }
  it.each([
    ['a position without a king', challenge('8/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', mate, '{Dê o mate.}'), /posição impossível/],
    ['the side that waits in check', challenge('R5k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1', mate, '{Dê o mate.}'), /o rei de quem não joga está em xeque/],
    ['a rule no move obeys', challenge('6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1', mate, '{Dê o mate.}'), /nenhum lance cumpre a regra "mate"/],
    ['a rule every move obeys', challenge('7k/8/8/8/8/8/r7/7K w - - 0 1', { Challenge: 'move', Accept: 'to:g1' }, '{Mova o rei.}'), /todo lance possível está certo/],
    ['a question with neither check nor stalemate', challenge(CORRIDOR, { Challenge: 'verdict' }, '{É mate?} 1. Rd7'), /não tem xeque nem afogamento/],
    ['a stalemate the choices leave out', challenge('7k/8/5KQ1/8/8/8/8/8 b - - 0 1', { Challenge: 'verdict' }, '{É mate?}'), /a resposta certa \("stalemate"\) não está/],
    ['a game that starts finished', challenge('R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', { Challenge: 'play', Goal: 'mate', Limit: '5' }, '{Jogue.}'), /começa acabada/],
    ['a request too long', challenge(CORRIDOR, mate, `{${'uma palavra '.repeat(13)}}`), /tem 26 palavras/],
    ['a request missing', challenge(CORRIDOR, mate, ''), /falta o pedido/],
    ['a last sentence too long', challenge(CORRIDOR, { ...mate, Takeaway: 'uma palavra '.repeat(13) }, '{Dê o mate.}'), /\[Takeaway\] tem 26 palavras/],
    ['a tag of another kind', challenge(CORRIDOR, { ...mate, Goal: 'mate' }, '{Dê o mate.}'), /\[Goal\] não vale/],
    ['a guided game that does not say 1', challenge('8/8/4k3/R7/1R6/8/8/6K1 w - - 0 1', { Challenge: 'play', Goal: 'mate', Limit: '6', Guided: 'sim' }, '{Siga a seta.}'), /\[Guided "sim"\] não existe/],
    ['a tag forgotten', challenge(CORRIDOR, {}, '{Dê o mate.}'), /\[Challenge ""\] não existe/],
    ['a right move marked as a mistake', challenge(CORRIDOR, mate, '{Dê o mate.} 1. Ra8# $2 {Não.}'), /a regra aceita/],
  ])('%s', (_, pgn, reason) => {
    expect(problemsOf(pgn)).toEqual([expect.stringMatching(reason)])
  })

  it('says the chapter and the move, for every course and all at once', () => {
    const ok = '[Event "Primeira"]\n\n1. e4 e5 *\n'
    const move = '[Event "Segunda"]\n\n1. e4 e5 2. Ke3 Nc6 *\n'
    const position = '[Event "Terceira"]\n[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/K7 w - - 0 1"]\n\n1. Ka2 *\n'
    expect(problemsOf([ok, move, position].join('\n'))).toEqual([
      'capítulo 2 ("Segunda"): lance impossível: 2. Ke3',
      expect.stringContaining('capítulo 3 ("Terceira"): posição impossível'),
    ])
  })

  it('a last sentence where nobody would see it', async () => {
    const takeaway = '[Takeaway "Rei preso atrás dos peões leva mate na última fileira."]\n'
    const moved = EXAMPLE.replace(takeaway, '').replace('[Challenge "verdict"]\n', `[Challenge "verdict"]\n${takeaway}`)
    await expect(parse(moved)).rejects.toThrow('"O mate do corredor | Desafio 2": [Takeaway] só vale no primeiro desafio')
    await expect(parse(`[Event "Peão"]\n${takeaway}\n1. e4 *\n`)).rejects.toThrow('[Takeaway] só vale')
  })

  it('a lesson of challenges with a demonstration too', async () => {
    const mixed = `[Event "O mate do corredor"]\n[ChapterName "O mate do corredor"]\n\n1. e4 *\n\n${EXAMPLE}`
    await expect(parse(mixed)).rejects.toThrow(/tem desafios e também demonstração/)
  })

  it('nothing in the courses of the repository', () => {
    const dir = resolve(__dirname, '../../../content')
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.pgn'))) expect(problemsOf(readFileSync(resolve(dir, file), 'utf8'))).toEqual([])
  })
})

describe('a course with challenges (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => app.close())

  const ingest = (pgn: string) => new IngestStudy(parser, engine, coach, app.get(PrismaContentRepository)).execute(pgn, { useAuthorComments: true, tutorial: true })
  const stored = async () => (await loadStoredOpening(ctx.prisma, 'desafios-de-exemplo'))!

  it('is one lesson with one exercise, and the reader gets the series', async () => {
    await ingest(EXAMPLE)
    const [lesson, ...others] = (await stored()).lessons
    expect(others).toEqual([])
    expect(lesson).toMatchObject({ title: 'O mate do corredor', sourceKey: 'mate-do-corredor', promise: 'Dar o mate na última fileira.' })

    const { body } = await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'aluno@example.com', password: 'securepass123', name: 'Aluno' })
    const detail: LessonDetail = (await request(app.getHttpServer()).get(`/api/lessons/${lesson.id}`).set('Authorization', `Bearer ${body.token}`).expect(200)).body
    expect(detail.exercises.map((e) => [e.type, e.moves.length, e.challenges?.map((c) => c.kind)])).toEqual([['PRACTICE', 0, ['move', 'verdict', 'move', 'play']]])
    expect(detail.exercises[0].description).toBe('Rei preso atrás dos peões leva mate na última fileira.')
  })

  it('comes back the same from its own PGN', async () => {
    const written = challenge(CORRIDOR, { Challenge: 'move', After: 'Muito \\"bem\\".' }, '{Avance.} 1. Rd7 (1. Ra7) (1. h3 $2 {Não.}) (1. g3 $2 {Também não.})', 'Lances escritos | Desafio 1')
    const black = challenge('5r1k/8/8/8/8/8/8/4K3 b - - 3 40', { Challenge: 'squares', Accept: 'attacked-by:h8', Orientation: 'black' }, '{Onde o rei alcança?}', 'Pretas | Desafio 1')
    await ingest(`${EXAMPLE}\n${written}\n${black}`)
    const before = await stored()
    const pgn = writeCoursePgn(before)
    expect(isEmptyPlan(planInPlaceUpdate(before, await parse(pgn)))).toBe(true)
    await ingest(pgn)
    expect(writeCoursePgn(await stored())).toBe(pgn)
  })

  it('takes the place of the old lesson with the same key, and keeps who had done it', async () => {
    const old = '[Event "Corredor"]\n[StudyName "Desafios de exemplo"]\n[ChapterName "Corredor"]\n[LessonKey "mate-do-corredor"]\n\n1. e4 e5 *\n'
    await ingest(old)
    const before = await stored()
    const user = await ctx.prisma.user.create({ data: { email: 'aluno@example.com', name: 'Aluno', password: 'x' } })
    const practice = before.lessons[0].exercises.find((e) => e.type === 'PRACTICE')!
    await ctx.prisma.userProgress.create({ data: { userId: user.id, exerciseId: practice.id, nextReview: new Date() } })

    const next = await parse(EXAMPLE)
    const plan = planInPlaceUpdate(before, next)
    expect(plan.exercises.map((e) => [e.exerciseId, e.challenges])).toEqual([[practice.id, { before: 0, after: 4, changed: [1, 2, 3, 4] }]])
    await applyInPlaceUpdate(ctx.prisma, plan, { pgn: EXAMPLE, current: writeCoursePgn(before) })
    const after = await stored()
    expect(isEmptyPlan(planInPlaceUpdate(after, next))).toBe(true)
    expect(after.lessons.map((l) => l.id)).toEqual(before.lessons.map((l) => l.id))
    const reworded = planInPlaceUpdate(after, await parse(EXAMPLE.replace('Rei preso', 'Um rei preso')))
    expect(reworded.exercises.map((e) => [e.after.description, e.challenges.changed])).toEqual([['Um rei preso atrás dos peões leva mate na última fileira.', []]])
    expect(await ctx.prisma.userProgress.count({ where: { exerciseId: practice.id } })).toBe(1)

    // And back, by the version kept with the release.
    await applyInPlaceUpdate(ctx.prisma, planInPlaceUpdate(after, await parse(writeCoursePgn(before))), { pgn: old, current: writeCoursePgn(after) })
    expect((await stored()).lessons[0].exercises.find((e) => e.id === practice.id)).toMatchObject({ challenges: null, retiredAt: null })
  })
})
