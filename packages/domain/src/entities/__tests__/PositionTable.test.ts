import { describe, expect, it } from 'vitest'
import { parsePositionTable } from '../PositionTable'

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
