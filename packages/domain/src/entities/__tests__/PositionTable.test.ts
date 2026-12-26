import { describe, expect, it } from 'vitest'
import { positionKey } from '../GameStart'
import { STARTING_FEN } from '../LessonBranch'
import { parsePositionTable, refuseUnanswered, unansweredPositions, type PositionTable } from '../PositionTable'

const table = () => ({
  readAt: '2026-12-25T12:00:00.000Z',
  positions: [{ key: 'a w - -', band: 'FROM_1000', games: 10, cost: 0.2, moves: [{ san: 'd4', games: 7, next: 'b b - -' }] }],
  answers: [{ key: 'a w - -', san: 'd4', loss: 0, reply: 'd5', facts: [{ kind: 'claims-center' }] }],
})

describe('parsePositionTable', () => {
  it('should read a complete table', () => {
    expect(parsePositionTable(table())).toEqual(table())
  })

  it('should refuse the same position or the same answer twice', () => {
    const { positions, answers } = table()
    expect(() => parsePositionTable({ ...table(), positions: [...positions, ...positions] })).toThrow('posição 2 repetida')
    expect(() => parsePositionTable({ ...table(), answers: [...answers, ...answers] })).toThrow('resposta 2 repetida')
    expect(parsePositionTable({ ...table(), positions: [...positions, { ...positions[0], band: 'FROM_1400' }] }).positions).toHaveLength(2)
  })

  it('should name the entry that is wrong', () => {
    const position = (over: object) => ({ ...table(), positions: [{ ...table().positions[0], ...over }] })
    const answer = (over: object) => ({ ...table(), answers: [{ ...table().answers[0], ...over }] })
    expect(() => parsePositionTable(position({ band: 'FROM_1200' }))).toThrow('posição 1 inválida')
    expect(() => parsePositionTable(position({ moves: [{ san: 'd4', games: 7 }] }))).toThrow('posição 1 inválida')
    expect(() => parsePositionTable(position({ games: 6 }))).toThrow('somam mais partidas')
    expect(() => parsePositionTable(answer({ loss: -1 }))).toThrow('resposta 1 inválida')
    expect(() => parsePositionTable(answer({ facts: [{ kind: 'wins' }] }))).toThrow('resposta 1 inválida')
    expect(() => parsePositionTable({ ...table(), readAt: 'ontem' })).toThrow('data')
    expect(() => parsePositionTable([])).toThrow('tabela')
  })
})

describe('refuseUnanswered', () => {
  const START = positionKey(STARTING_FEN)
  const [E4, D4, D4D5] = ['e4 b - -', 'd4 b - -', 'd4d5 w - -']
  const position = (key: string, moves: [string, number, string][], cost: number | null = 0.2): PositionTable['positions'][number] => ({
    key, band: 'UP_TO_1000', games: 1000, cost, moves: moves.map(([san, games, next]) => ({ san, games, next })),
  })
  const answer = (key: string, san: string) => ({ key, san, loss: 0, reply: null, facts: [] })
  const rare = (key: string) => ({ ...position(key, [], null), games: 10 })
  const positions = [rare('far w - -'), rare('far b - -'), position(START, [['e4', 600, E4], ['d4', 200, D4], ['a3', 9, 'a3 b - -']]), position(E4, [['e5', 900, 'far w - -']]), position(D4, [['d5', 900, D4D5]]), position(D4D5, [['Bf4', 500, 'far b - -']]), position('a3 b - -', [], null)]
  const answers = [answer(START, 'e4'), answer(E4, 'e5'), answer(D4, 'd5'), answer(D4D5, 'Bf4')]
  const whole = { readAt: '2026-12-25T12:00:00.000Z', positions, answers }

  it('should accept a table that answers both sides, whatever it says about a first move nobody plays', () => {
    expect(unansweredPositions(whole)).toEqual([])
  })

  it('should list the position that is the opponent’s for White and the student’s for Black', () => {
    expect(() => refuseUnanswered({ ...whole, answers: answers.filter(({ key }) => key !== E4) })).toThrow(`UP_TO_1000, pretas, e4 (${E4})`)
    expect(unansweredPositions({ ...whole, answers: answers.filter(({ key }) => key !== D4D5) })).toEqual([`UP_TO_1000, brancas, d4 d5 (${D4D5})`])
  })

  it('should follow what the page offers, however few choose it', () => {
    const c4 = [position('c4 b - -', [['e5', 900, 'c4e5 w - -']])]
    const start = position(START, [['e4', 600, E4], ['d4', 200, D4], ['c4', 40, 'c4 b - -']])
    const table = { ...whole, positions: [...positions.filter(({ key }) => key !== START), start, ...c4], answers: [...answers, answer('c4 b - -', 'e5')] }
    expect(unansweredPositions(table)).toEqual([])
    expect(unansweredPositions({ ...table, answers: [...table.answers, answer(START, 'c4')] })).toEqual(['UP_TO_1000, brancas, c4 e5 (c4e5 w - -)'])
  })

  it('should list what has answers and no average loss', () => {
    expect(unansweredPositions({ ...whole, positions: positions.map((p) => (p.key === E4 ? { ...p, cost: null } : p)) })).toEqual([`UP_TO_1000, pretas, e4 (${E4})`])
  })
})
