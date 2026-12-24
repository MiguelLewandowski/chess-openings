import { describe, expect, it } from 'vitest'
import type { ExerciseMove } from '@/store/GameStore'
import { ChessWrapper } from '@/lib/chess'
import { closingRows, memoryRows, moveMark, type PageCell, type PageRow } from '@/lib/memory-page'

function lineOf(sans: string[], opponent: 'white' | 'black'): ExerciseMove[] {
  let fen = ChessWrapper.STARTING_FEN
  return sans.map((san, index) => {
    fen = ChessWrapper.playMove(fen, san)!.newFen
    return { id: `m${index}`, parentId: index ? `m${index - 1}` : null, san, fen, isOpponentResponse: (index % 2 === 0) === (opponent === 'white'), isMainLine: true } as unknown as ExerciseMove
  })
}
const nothing = { missed: [], helped: [] }

describe('the page written from memory', () => {
  it('rules every row of the line, writes what was played and leaves a blank for the next move', () => {
    const line = lineOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], 'black')
    const rows = memoryRows({ line, startNodeId: null, currentNodeId: 'm1' }, nothing)
    expect(rows.map((row) => [row.number, row.white?.move.san ?? null, row.black?.move.san ?? null, row.waiting, row.ahead])).toEqual([
      [1, 'e4', 'e5', null, false],
      [2, null, null, 'white', false],
      [3, null, null, null, true],
    ])
    expect(rows[0].black?.state).toBe('theirs')
  })

  it('waits in the black column for a Black repertoire, and nowhere while the other side thinks', () => {
    const line = lineOf(['e4', 'e6', 'd4', 'd5'], 'white')
    expect(memoryRows({ line, startNodeId: null, currentNodeId: 'm0' }, nothing)[0].waiting).toBe('black')
    expect(memoryRows({ line, startNodeId: null, currentNodeId: 'm1' }, nothing).some((row) => row.waiting)).toBe(false)
  })

  it('greys the start already known and marks the rest by what each move cost', () => {
    const line = lineOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'], 'black')
    const detail = { missed: [{ move: 3, played: 'Bb5' }], helped: [{ move: 4, help: 'piece' as const }] }
    const rows = memoryRows({ line, startNodeId: 'm1', currentNodeId: 'm6' }, detail)
    expect(rows.map((row) => row.white?.state)).toEqual(['known', 'ink', 'failed', 'pencil'])
  })
})

describe('moveMark', () => {
  it('is ink when nothing was asked, pencil for the piece, failed for a miss or the move shown', () => {
    expect(moveMark(nothing, 1)).toBe('ink')
    expect(moveMark({ helped: [{ move: 1, help: 'piece' }] }, 1)).toBe('pencil')
    expect(moveMark({ helped: [{ move: 1, help: 'answer' }] }, 1)).toBe('failed')
    expect(moveMark({ missed: [{ move: 1, played: 'a3' }] }, 1)).toBe('failed')
  })
})

describe('closingRows', () => {
  const cell = (state: string) => ({ move: { id: 'm' }, state }) as unknown as PageCell
  const row = (number: number, state: string): PageRow => ({ number, white: cell(state), black: cell(state === 'known' ? 'known' : 'theirs'), waiting: null, ahead: false })
  const numbers = (rows: PageRow[]) => rows.map((r) => r.number)

  it('leaves out the start the student already knew', () => {
    expect(numbers(closingRows([row(1, 'known'), row(2, 'ink'), row(3, 'pencil')], 7))).toEqual([2, 3])
  })

  it('drops the oldest rows where nothing got away, and keeps the ones to look at', () => {
    const rows = [row(1, 'ink'), row(2, 'failed'), row(3, 'ink'), row(4, 'ink'), row(5, 'ink')]
    expect(numbers(closingRows(rows, 3))).toEqual([2, 4, 5])
    expect(numbers(closingRows([1, 2, 3].map((n) => row(n, 'failed')), 2))).toEqual([2, 3])
  })
})
