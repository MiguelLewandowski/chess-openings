import { describe, expect, it } from 'vitest'
import { drawOpeningStart, OPENING_STARTS, openingStartsFromLessons, type OpeningStarts } from '../OpeningStart'

const LONDON = OPENING_STARTS.get('sistema-londres') as OpeningStarts
const replies = { '1...d5': 53, '1...Cf6': 12, '1...e6': 10, '1...e5': 7 }
const draw = (studied: (string | null)[], at: number) => drawOpeningStart(LONDON, { studied, replies }, () => at).line.join(' ')

describe('drawOpeningStart', () => {
  it('starts from the only branch the student has studied, whatever the draw', () => {
    expect(draw(['1...e6'], 0)).toBe('d4 e6 Bf4')
    expect(draw(['1...e6'], 0.999)).toBe('d4 e6 Bf4')
  })

  it('draws among the studied branches by how often each reply is played', () => {
    // 53 out of 65 for 1...d5.
    expect(draw(['1...d5', '1...Cf6'], 0.8)).toBe('d4 d5 Bf4')
    expect(draw(['1...d5', '1...Cf6'], 0.83)).toBe('d4 Nf6 Bf4')
  })

  it('uses every branch when none was studied, and equal chances when nobody measured them', () => {
    expect(draw([null], 0.99)).toBe('d4 e5 dxe5')
    expect(drawOpeningStart(LONDON, { studied: [], replies: {} }, () => 0.26).line.join(' ')).toBe('d4 Nf6 Bf4')
  })

  it('finds the only branch of a course without branches', () => {
    const starts: OpeningStarts = { color: 'black', lines: { '': ['e4', 'c5', 'Nf3', 'd6'] } }
    expect(drawOpeningStart(starts, { studied: [null], replies: {} }, () => 0)).toEqual({ color: 'black', line: ['e4', 'c5', 'Nf3', 'd6'] })
  })
})

describe('openingStartsFromLessons', () => {
  const moves = (line: string) => line.split(' ')
  const lessons = (branch: string | null, ...lines: string[]) => lines.map((line) => ({ branch, line: moves(line) }))

  it('stops where the lessons of a branch part, with the opponent to move', () => {
    // They part on Black's fourth move.
    const italian = lessons('3...Bc5', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4')
    expect(openingStartsFromLessons(italian, 'white')?.lines['3...Bc5']).toEqual(moves('e4 e5 Nf3 Nc6 Bc4 Bc5 c3'))
  })

  it('takes back a reply the lessons share when the student is the one who parts', () => {
    const scotch = lessons(null, 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'e4 e5 Nf3 Nc6 d4 exd4 Bc4')
    expect(openingStartsFromLessons(scotch, 'white')?.lines['']).toEqual(moves('e4 e5 Nf3 Nc6 d4'))
  })

  it('gives the student two moves of their own, even if the lessons part before', () => {
    const sicilian = lessons(null, 'e4 c5 Nf3 d6 d4 cxd4', 'e4 c5 c3 Nf6 e5 Nd5')
    expect(openingStartsFromLessons(sicilian, 'black')?.lines['']).toEqual(moves('e4 c5 Nf3 d6'))
  })

  it('does not start a one-lesson branch at the end of its line', () => {
    expect(openingStartsFromLessons(lessons('2...d6', 'e4 e5 Nf3 d6 d4 exd4 Nxd4'), 'white')?.lines['2...d6']).toEqual(moves('e4 e5 Nf3'))
  })

  it('has nothing for lines too short to play', () => {
    expect(openingStartsFromLessons(lessons(null, 'e4 e5'), 'white')).toBeNull()
    expect(openingStartsFromLessons([], 'black')).toBeNull()
  })
})
