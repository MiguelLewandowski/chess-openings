import { lectureSearch, WINDOW_WORDS } from '../src/infrastructure/assistant/search/lecture-search'
import { questionTerms, terms } from '../src/infrastructure/assistant/search/terms'
import { LECTURES, lineBoard, LONG_ANSWER, NOT_IN_THE_CLASSES, QUESTIONS } from './fixtures/invented-lectures'

// How good the search is, measured on an invented collection. A change that finds less fails here:
// raise the floors when it gets better, never lower them to make it pass.
const FLOOR_FIRST = 19
const FLOOR_LISTED = 20

const { search } = lectureSearch(LECTURES)
const ids = (question: string, fen?: string, limit = 5) => search({ question, fen, limit }).map((hit) => hit.excerpt.id)

describe('the search in the classes', () => {
  it('finds the right excerpt for the 20 questions', () => {
    const results = QUESTIONS.map(({ question, line, right }) => {
      const place = ids(question, line && lineBoard(line)).findIndex((id) => right.includes(id))
      return { question, place }
    })
    const first = results.filter(({ place }) => place === 0).length
    const listed = results.filter(({ place }) => place >= 0).length
    console.log(`Busca nas aulas: ${first}/20 em primeiro, ${listed}/20 entre os 5 primeiros`)
    expect(results.filter(({ place }) => place < 0)).toEqual([])
    expect(listed).toBeGreaterThanOrEqual(FLOOR_LISTED)
    expect(first).toBeGreaterThanOrEqual(FLOOR_FIRST)
  })

  it('comes back empty when the classes have nothing near it', () => {
    for (const question of NOT_IN_THE_CLASSES) expect({ question, found: ids(question) }).toEqual({ question, found: [] })
  })

  it('says whether the board is the same, a neighbour or only the same pawns', () => {
    const match = (line: string, id: string) => search({ question: 'o que faço aqui?', fen: lineBoard(line), limit: 10 }).find((hit) => hit.excerpt.id === id)?.match
    expect(match('e4 e5 Nf3 Nc6 Bb5 a6', 'espanhola-a6')).toBe('same')
    expect(match('e4 e5 Nf3 Nc6 Bb5 a6 Ba4', 'espanhola-a6')).toBe('near')
    expect(match('d4 d5 Nf3 Nf6 e3 e6 Bd3 Be7 O-O O-O', 'colle-plano')).toBe('structure')
  })

  it('finds the position by another order of moves', () => {
    expect(ids('e aqui?', lineBoard('Nf3 Nf6 d4 e6 e3 d5 Bd3'))[0]).toBe('colle-plano')
  })

  it('shows the part of a long excerpt that answers, not its first words', () => {
    const hit = search({ question: 'como funciona o garfo de cavalo em c7?', limit: 5 }).find(({ excerpt }) => excerpt.id === 'longo')
    expect(hit?.shown).toContain(LONG_ANSWER)
    expect(hit?.shown.split(/\s+/)).toHaveLength(WINDOW_WORDS)
    expect(hit?.excerpt.text).toContain(hit?.shown)
  })

  it('reads a move the way it is typed, said or written', () => {
    expect(questionTerms('e se cavalo f3?')).toEqual(expect.arrayContaining(terms('Nf3')))
    expect(terms('Cf3')).toEqual(terms('Nf3'))
    expect(terms('0-0')).toEqual(terms('O-O'))
  })
})
