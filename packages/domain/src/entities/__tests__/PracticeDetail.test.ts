import { describe, expect, it } from 'vitest'
import { locatePracticeDetail, studentMoveNumber } from '../PracticeDetail'

// 1.e4 e5 2.Bc4 Nc6 3.Nf3, the student with White; `fen` names the position after the move.
const node = (id: string, san: string, parentId: string | null, isOpponentResponse = false) => ({ id, san, fen: `after ${san}`, parentId, isOpponentResponse })
const LINE = [node('1', 'e4', null), node('2', 'e5', '1', true), node('3', 'Bc4', '2'), node('4', 'Nc6', '3', true), node('5', 'Nf3', '4')]
const line = { initialFen: 'start', moves: LINE }

describe('studentMoveNumber', () => {
  it("numbers the student's moves alone, from 1", () => {
    expect(studentMoveNumber(LINE, null)).toBe(1)
    expect(studentMoveNumber(LINE, '2')).toBe(2)
    expect(studentMoveNumber(LINE, '4')).toBe(3)
  })

  it('starts at 1 too when the opponent opens the line', () => {
    const black = [node('1', 'e4', null, true), node('2', 'e6', '1')]
    expect(studentMoveNumber(black, '1')).toBe(1)
  })
})

describe('locatePracticeDetail', () => {
  it('puts the position and the move of the line beside what was played', () => {
    const missed = [{ move: 1, played: 'd4' }, { move: 3, played: 'Nc3' }, { move: 3, played: 'd3' }]
    expect(locatePracticeDetail(line, { missed }).missed).toEqual([
      { move: 1, fen: 'start', expected: 'e4', played: 'd4' },
      { move: 3, fen: 'after Nc6', expected: 'Nf3', played: 'Nc3' },
      { move: 3, fen: 'after Nc6', expected: 'Nf3', played: 'd3' },
    ])
  })

  it('does the same with the hints', () => {
    expect(locatePracticeDetail(line, { helped: [{ move: 2, help: 'answer' }] }).helped).toEqual([{ move: 2, fen: 'after e5', expected: 'Bc4', help: 'answer' }])
  })

  it('drops a move the line does not have and tells "nothing missed" from "not said"', () => {
    expect(locatePracticeDetail(line, { missed: [{ move: 4, played: 'd4' }] }).missed).toEqual([])
    expect(locatePracticeDetail(line, { missed: [] })).toEqual({ missed: [], helped: null })
    expect(locatePracticeDetail(line, {})).toEqual({ missed: null, helped: null })
  })

  it('follows the path of the run, so a move missed in a deviation keeps its own position', () => {
    const moves = [...LINE, node('6', 'd6', '3', true), node('7', 'd4', '6')]
    const missed = [{ move: 2, played: 'Nf3' }, { move: 3, played: 'Nc3' }]
    expect(locatePracticeDetail({ initialFen: 'start', moves }, { missed, path: ['e4', 'e5', 'Bc4', 'd6', 'd4'] }).missed).toEqual([
      { move: 2, fen: 'after e5', expected: 'Bc4', played: 'Nf3' },
      { move: 3, fen: 'after d6', expected: 'd4', played: 'Nc3' },
    ])
  })

  it('drops what was missed after the path leaves the lesson', () => {
    const missed = [{ move: 1, played: 'd4' }, { move: 3, played: 'Nc3' }]
    expect(locatePracticeDetail(line, { missed, path: ['e4', 'e5', 'Bc4', 'h6', 'Nf3'] }).missed).toEqual([{ move: 1, fen: 'start', expected: 'e4', played: 'd4' }])
  })
})
