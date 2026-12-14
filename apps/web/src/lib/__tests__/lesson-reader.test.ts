import { describe, expect, it } from 'vitest'
import type { ExerciseMove } from '@/store/GameStore'
import { diagramCaption, evaluationWords, isTypingTarget, linePosition, lineMoves, mainLine } from '../lesson-reader'

const move = (id: string, san: string, fen: string, parentId: string | null, isOpponentResponse = false): ExerciseMove => ({
  id, san, fen, parentId, isOpponentResponse, coachInsights: null, visualMarkers: null,
})

// 1.e4 e5 2.Nf3, with a side branch 2.Bc4 that the main line must skip.
const LINE: ExerciseMove[] = [
  move('m1', 'e4', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', null),
  move('m2', 'e5', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2', 'm1', true),
  move('m3', 'Nf3', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'm2'),
  move('x3', 'Bc4', 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2', 'm2'),
]

describe('mainLine', () => {
  it('follows the first child of every move', () => {
    expect(mainLine(LINE).map((m) => m.id)).toEqual(['m1', 'm2', 'm3'])
  })

  it('is empty without moves', () => {
    expect(mainLine([])).toEqual([])
  })
})

describe('linePosition', () => {
  const line = mainLine(LINE)

  it('counts the moves played out of the whole line', () => {
    expect(linePosition(line, 'm2')).toEqual({ current: 2, total: 3 })
  })

  it('is at zero before the first move', () => {
    expect(linePosition(line, null)).toEqual({ current: 0, total: 3 })
  })
})

describe('diagramCaption', () => {
  const line = mainLine(LINE)

  it('numbers the diagram by the move and names it in the course letters', () => {
    expect(diagramCaption(line, 'm3', 'pt')).toEqual({ number: 3, move: '2.Cf3' })
    expect(diagramCaption(line, 'm3', 'en')).toEqual({ number: 3, move: '2.Nf3' })
  })

  it('writes a Black move with the ellipsis', () => {
    expect(diagramCaption(line, 'm2', 'pt')).toEqual({ number: 2, move: '1...e5' })
  })

  it('is null for the starting position', () => {
    expect(diagramCaption(line, null, 'pt')).toBeNull()
  })
})

describe('lineMoves', () => {
  const line = mainLine(LINE)

  it('numbers White moves only, like a book', () => {
    const { moves } = lineMoves(line, 'm3', 'watch', 'pt')
    expect(moves.map((m) => m.label)).toEqual(['1.e4', 'e5', '2.Cf3'])
  })

  it('marks the current move and, in the demonstration, shows what comes next', () => {
    const { moves, hidden } = lineMoves(line, 'm1', 'watch', 'pt')
    expect(moves.map((m) => m.state)).toEqual(['current', 'upcoming', 'upcoming'])
    expect(hidden).toBe(0)
  })

  it('hides the moves still to be played in practice, so the line is not given away', () => {
    const { moves, hidden } = lineMoves(line, 'm1', 'practice', 'pt')
    expect(moves.map((m) => m.label)).toEqual(['1.e4'])
    expect(hidden).toBe(2)
  })

  it('opens a line that starts with Black with its number', () => {
    const fromBlack = [
      move('b1', 'a6', 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6', null),
      move('b2', 'Be2', 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP1BPPP/R1BQK2R b KQkq - 1 6', 'b1', true),
    ]
    expect(lineMoves(fromBlack, 'b2', 'watch', 'pt').moves.map((m) => m.label)).toEqual(['5...a6', '6.Be2'])
  })
})

describe('evaluationWords', () => {
  it('reads a small edge for White with the locale decimal comma', () => {
    expect(evaluationWords({ kind: 'cp', cp: 60 }, 'pt')).toEqual({ level: 'slight', side: 'white', value: '+0,6' })
    expect(evaluationWords({ kind: 'cp', cp: 60 }, 'en')).toEqual({ level: 'slight', side: 'white', value: '+0.6' })
  })

  it('calls a near-zero score balanced, without a side', () => {
    expect(evaluationWords({ kind: 'cp', cp: 20 }, 'pt')).toEqual({ level: 'equal', side: null, value: '+0,2' })
    expect(evaluationWords({ kind: 'cp', cp: 0 }, 'es')).toEqual({ level: 'equal', side: null, value: '0,0' })
  })

  it('grades the edge for Black with a real minus sign', () => {
    expect(evaluationWords({ kind: 'cp', cp: -150 }, 'pt')).toEqual({ level: 'clear', side: 'black', value: '−1,5' })
    expect(evaluationWords({ kind: 'cp', cp: -310 }, 'pt')).toEqual({ level: 'decisive', side: 'black', value: '−3,1' })
  })

  it('calls −1,9 a clear edge for Black, not a decisive one (audit 14/12, French L9 6...f5)', () => {
    expect(evaluationWords({ kind: 'cp', cp: -190 }, 'pt')).toEqual({ level: 'clear', side: 'black', value: '−1,9' })
    expect(evaluationWords({ kind: 'cp', cp: -177 }, 'pt')).toEqual({ level: 'clear', side: 'black', value: '−1,8' })
  })

  it('puts the thresholds on the better side', () => {
    expect(evaluationWords({ kind: 'cp', cp: 30 }, 'pt').level).toBe('equal')
    expect(evaluationWords({ kind: 'cp', cp: 100 }, 'pt').level).toBe('slight')
    expect(evaluationWords({ kind: 'cp', cp: 250 }, 'pt').level).toBe('clear')
  })

  it('names a forced mate and a finished one', () => {
    expect(evaluationWords({ kind: 'mate', winner: 'white', moves: 3 }, 'pt')).toEqual({ level: 'mate', side: 'white', value: '3' })
    expect(evaluationWords({ kind: 'mate', winner: 'black', moves: 0 }, 'pt')).toEqual({ level: 'mated', side: 'black', value: '0-1' })
  })
})

describe('isTypingTarget', () => {
  it('lets the arrows through on the page and on buttons', () => {
    expect(isTypingTarget(null)).toBe(false)
    expect(isTypingTarget({ tagName: 'BUTTON' })).toBe(false)
    expect(isTypingTarget({ tagName: 'BODY' })).toBe(false)
  })

  it('leaves text fields and editable areas alone', () => {
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true)
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true)
    expect(isTypingTarget({ tagName: 'SELECT' })).toBe(true)
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
  })
})
