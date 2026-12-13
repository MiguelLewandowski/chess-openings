import { describe, it, expect } from 'vitest'
import { lichessExplorerUrl } from '../lichess-explorer'

describe('lichessExplorerUrl', () => {
  it('opens the analysis board at the position, with the opening explorer open', () => {
    // English Opening, 1.c4 e5: the FEN with "_" for spaces (lila's Fen.clean turns them back).
    expect(lichessExplorerUrl(['c4', 'e5'], 'white')).toBe(
      'https://lichess.org/analysis/standard/rnbqkbnr/pppp1ppp/8/4p3/2P5/8/PP1PPPPP/RNBQKBNR_w_KQkq_-_0_2#explorer',
    )
  })

  it('turns the board to the player when they have Black', () => {
    expect(lichessExplorerUrl(['e4', 'c6'], 'black')).toBe(
      'https://lichess.org/analysis/standard/rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR_w_KQkq_-_0_2?color=black#explorer',
    )
  })

  it('escapes nothing it does not need: the en passant square and castling stay readable', () => {
    const url = lichessExplorerUrl(['e4', 'Nf6', 'e5', 'd5'], 'white')
    expect(url).toContain('_w_KQkq_d6_0_3#explorer')
    expect(url).not.toContain(' ')
  })

  it('starts from the initial position when there are no moves', () => {
    expect(lichessExplorerUrl([], 'white')).toBe(
      'https://lichess.org/analysis/standard/rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR_w_KQkq_-_0_1#explorer',
    )
  })
})
