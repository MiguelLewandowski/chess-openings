import { describe, it, expect } from 'vitest'
import { lichessOpeningTags } from '../PuzzleOpening'

describe('lichessOpeningTags', () => {
  it('should map a course name in Portuguese to the Lichess opening family', () => {
    expect(lichessOpeningTags('Abertura do Bispo')).toEqual(['Bishops_Opening'])
    expect(lichessOpeningTags('Caro-Kann: Trocas — Equilibrado')).toEqual(['Caro-Kann_Defense'])
    expect(lichessOpeningTags('Defesa Francesa')).toEqual(['French_Defense'])
  })

  it('should match the whole name, not its first word', () => {
    // The old filter took "Defesa" and matched every defense in the database.
    expect(lichessOpeningTags('Defesa Siciliana')).toEqual(['Sicilian_Defense'])
    expect(lichessOpeningTags('Gambito do Rei')).toEqual(['Kings_Gambit', 'Kings_Gambit_Accepted', 'Kings_Gambit_Declined'])
  })

  it('should map an opening that Lichess files as a variation', () => {
    expect(lichessOpeningTags('Sistema Londres')).toContain('Queens_Pawn_Game_London_System')
  })

  it('should read English and Spanish names and ignore accents and case', () => {
    expect(lichessOpeningTags("Bishop's Opening")).toEqual(['Bishops_Opening'])
    expect(lichessOpeningTags('APERTURA ESPAÑOLA')).toEqual(['Ruy_Lopez'])
  })

  it('should give nothing for a course that is not an opening', () => {
    expect(lichessOpeningTags('Primeiros passos')).toEqual([])
  })
})
