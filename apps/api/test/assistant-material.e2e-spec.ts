import { readExcerpts, readNotes, type MaterialExcerpt } from '../src/infrastructure/assistant/course-material'
import { applyMaterial, planMaterial } from '../src/infrastructure/repositories/course-material-load'
import { PrismaLessonMaterialRepository } from '../src/infrastructure/repositories/prisma-lesson-material.repository'
import { lineBoard } from './fixtures/invented-lectures'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const BOARD = lineBoard('d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 b3')
const POSITION = BOARD.split(' ').slice(0, 4).join(' ')

const row = (key: string, changes: Partial<MaterialExcerpt> = {}): MaterialExcerpt => ({
  key, title: 'Aula do Professor Exemplo', url: 'https://example.com/aula', startsAt: 60, text: 'Com b3 o bispo vai para b2.', boards: [BOARD], words: [[61.5, 'Com', 1], [62, 'b3', 0]], ...changes,
})
const file = (...rows: object[]) => rows.map((value) => JSON.stringify(value)).join('\n')

describe('The material of a course', () => {
  describe('reading the files', () => {
    it('reads the excerpts and leaves out the ones marked to skip', () => {
      expect(readExcerpts(`${file(row('a'), { key: 'b', skip: true })}\n\n`)).toEqual({ excerpts: [row('a')], skipped: 1, problems: [] })
    })

    it('says the line and the reason of each row that is wrong', () => {
      const { excerpts, problems } = readExcerpts(
        [file(row('a'), row('a'), row('b', { url: 'http://example.com' }), row('c', { boards: ['não é um fen'] }), { ...row('d'), words: ['solta'] }, { ...row('e'), text: ' ' }), '{quebrada'].join('\n'),
      )
      expect(excerpts).toHaveLength(1)
      expect(problems.map((problem) => problem.slice(0, 16))).toEqual([2, 3, 4, 5, 6, 7].map((line) => `trechos, linha ${line}`))
    })

    it('replays every line of the engine and refuses the ones that are not possible', () => {
      const good = [{ san: ['Nc6', 'O-O'], cp: 20, mate: null }]
      expect(readNotes(JSON.stringify({ [POSITION]: good }))).toEqual({ notes: [{ position: POSITION, lines: good }], problems: [] })
      expect(readNotes(JSON.stringify({ [POSITION]: [{ san: ['Nc6', 'Ke3'], cp: 20 }] })).problems).toHaveLength(1)
      expect(readNotes(JSON.stringify({ 'casa vazia': good })).problems).toHaveLength(1)
      expect(readNotes('[]').problems).toHaveLength(1)
    })
  })

  describe('in the database', () => {
    let ctx: TestContext
    beforeAll(async () => {
      ctx = await createTestApp()
    })
    beforeEach(() => resetDatabase(ctx.prisma))
    afterAll(() => ctx.app.close())

    it('replaces the excerpts of the course only, and keeps the id of the ones that stay', async () => {
      await applyMaterial(ctx.prisma, 'colle', [row('a'), row('b')], [{ position: POSITION, lines: [{ san: ['Nc6'], cp: 20, mate: null }] }])
      await applyMaterial(ctx.prisma, 'outro', [row('a')], [])
      const { id } = await ctx.prisma.lectureExcerpt.findUniqueOrThrow({ where: { course_key: { course: 'colle', key: 'a' } } })

      const next = [row('a', { text: 'Texto corrigido.' }), row('c')]
      expect(await planMaterial(ctx.prisma, 'colle', next, [])).toEqual({ created: 1, updated: 1, removed: 1, newPositions: 0, knownPositions: 0 })
      await applyMaterial(ctx.prisma, 'colle', next, [])
      const stored = await ctx.prisma.lectureExcerpt.findMany({ where: { course: 'colle' }, orderBy: { key: 'asc' } })
      expect(stored.map(({ key, text }) => [key, text])).toEqual([['a', 'Texto corrigido.'], ['c', row('c').text]])
      expect(stored[0].id).toBe(id)
      expect(await ctx.prisma.lectureExcerpt.count({ where: { course: 'outro' } })).toBe(1)
      expect(await ctx.prisma.lessonEngineNote.count()).toBe(1)
    })

    it('searches the classes of the course by the board and by the words, and brings the seconds of the speech', async () => {
      await applyMaterial(ctx.prisma, 'colle', [row('a'), row('b', { text: 'No final o rei vira peça de ataque.', title: 'Rei no final', boards: [] })], [])
      await applyMaterial(ctx.prisma, 'outro', [row('z')], [])
      const material = new PrismaLessonMaterialRepository(ctx.prisma)

      const here = await material.findExcerpts({ course: 'colle', question: 'e agora?', fen: BOARD })
      expect(here.byBoard).toHaveLength(1)
      expect(here.byBoard[0]).toMatchObject({ match: 'same', excerpt: { startsAt: 60, words: [{ at: 61.5, word: 'Com', sure: true }, { at: 62, word: 'b3', sure: false }] } })

      const words = await material.findExcerpts({ course: 'colle', question: 'o que faço com o rei no final?', fen: BOARD })
      expect(words.byWords[0]).toMatchObject({ match: null, excerpt: { title: 'Rei no final' } })
      expect(await material.findExcerpts({ course: 'vazio', question: 'e agora?', fen: BOARD })).toEqual({ byBoard: [], byWords: [] })
    })
  })
})
