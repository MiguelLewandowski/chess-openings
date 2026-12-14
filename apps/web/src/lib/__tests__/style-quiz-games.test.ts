import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { STYLE_CARD_POSITIONS, STYLE_QUIZ, type BoardQuestion } from '@chess-openings/domain'

// The quiz and the card name real games and say who played what. These are the games, move by
// move, up to a little past the position shown (enough to check the notes: "Ne2 and Kb1 over the
// next two moves", "the knight reached f5"). Sources: the Lichess masters database (game ids in
// the comments) and, for the two games older than it, the move lists on Wikipedia ("Opera Game",
// "Game of the Century (chess)").
const GAMES: Record<string, string> = {
  // Karpov x Kasparov, World Championship, Lyon 1990, game 21 (lichess.org/4beBChZJ).
  karpov1990: '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. f3 O-O 6. Be3 e5 7. d5 Nh5 8. Qd2 f5 9. O-O-O a6 10. Bd3 c5 11. dxc6 Nxc6 12. Nd5 Be6 13. Bb6 Qd7 14. Ne2 Rac8 15. Kb1 Qf7',
  // Timman x Petrosian, Rio de Janeiro Interzonal 1979 (lichess.org/pFotdTmm). Drawn.
  petrosian1979: '1. c4 g6 2. d4 Bg7 3. Nc3 d6 4. e4 Nf6 5. f3 c6 6. Be3 O-O 7. Bd3 a6 8. Nge2 b5 9. Qd2 Nbd7 10. b3 e5 11. d5 cxd5 12. cxd5 Nc5 13. Bc2 Nh5 14. O-O f5 15. b4 Nd7 16. exf5 gxf5 17. Rac1 Nb6 18. Bb3 Nf6 19. Kh1 f4',
  // Kasparov x Kramnik, Linares 2003 (lichess.org/B0EL1LtT). Drawn.
  kasparov2003: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. h3 Bb7 9. d3 d6 10. a3 Nb8 11. Nbd2 Nbd7 12. Nf1 Re8 13. Ba2 c6 14. Ng3 Bf8 15. Nf5 d5',
  // Anand x Carlsen, Grand Slam Final, Bilbao 2010 (lichess.org/ItvPp7aI). Drawn.
  carlsen2010: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8 13. a4 Bf8 14. Bd3 c6 15. b4 Nb6',
  // Morphy x Duke of Brunswick and Count Isouard, Paris 1858, the Opera Game (Wikipedia).
  morphy: '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#',
  // Byrne x Fischer, New York 1956, the Game of the Century (Wikipedia).
  fischer: '1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3',
  // Karpov x Unzicker, Nice Olympiad 1974 (lichess.org/LExVAxta).
  karpov: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 11. d4 Qc7 12. Nbd2 Nc6 13. d5 Nd8 14. a4 Rb8 15. axb5 axb5 16. b4 Nb7 17. Nf1 Bd7 18. Be3 Ra8 19. Qd2 Rfc8 20. Bd3 g6 21. Ng3 Bf8 22. Ra2 c4 23. Bb1 Qd8 24. Ba7 Ne8',
}
GAMES.petrosian = GAMES.petrosian1979

const boards = [...STYLE_QUIZ.filter((q): q is BoardQuestion => q.kind === 'board'), ...STYLE_CARD_POSITIONS]

// The position of a game just before the given move, and the moves played from there on.
function fromGame(pgn: string, moveNumber: number, side: 'w' | 'b') {
  const game = new Chess()
  game.loadPgn(pgn)
  const history = game.history()
  const ply = (moveNumber - 1) * 2 + (side === 'b' ? 1 : 0)
  const board = new Chess()
  for (const san of history.slice(0, ply)) board.move(san)
  return { fen: board.fen(), next: history.slice(ply) }
}

// Did the master play `san` in this position? The check behind every "X jogou" on screen.
function masterPlayed(question: BoardQuestion, san: string): boolean {
  const { next } = fromGame(GAMES[question.id], question.moveNumber, question.sideToMove)
  return next[0] === san
}

describe('style quiz: the positions are the real games', () => {
  for (const question of boards) {
    it(`${question.id}: the FEN is the game before ${question.moveNumber}${question.sideToMove === 'w' ? '.' : '...'}, and ${question.masterMove} is what ${question.master} played`, () => {
      expect(GAMES[question.id], `PGN of ${question.id}`).toBeTruthy()
      const { fen } = fromGame(GAMES[question.id], question.moveNumber, question.sideToMove)
      // Move counters aside: the FEN only has to be the same position.
      expect(question.fen.split(' ').slice(0, 4)).toEqual(fen.split(' ').slice(0, 4))
      expect(masterPlayed(question, question.masterMove)).toBe(true)
    })
  }

  it('catches a move the master did not play (golden fixture: the old Guardian card said Morphy played 10.Bd3)', () => {
    const morphy = STYLE_CARD_POSITIONS.find((q) => q.id === 'morphy')!
    expect(masterPlayed(morphy, 'Bd3')).toBe(false)
    expect(masterPlayed(morphy, 'Nxb5')).toBe(true)
  })

  it('the notes tell what happened next in the game', () => {
    const next = (id: string) => {
      const q = boards.find((b) => b.id === id)!
      return fromGame(GAMES[id], q.moveNumber, q.sideToMove).next
    }
    // "Karpov jogou 13.Bb6 e, nos dois lances seguintes, Ce2 e Rb1."
    expect([next('karpov1990')[0], next('karpov1990')[2], next('karpov1990')[4]]).toEqual(['Bb6', 'Ne2', 'Kb1'])
    // "Petrosian jogou 18...Cf6 e, no lance seguinte, f4."
    expect([next('petrosian1979')[0], next('petrosian1979')[2]]).toEqual(['Nf6', 'f4'])
    // "Kasparov jogou 14.Cg3, e o cavalo chegou a f5 no lance seguinte."
    expect([next('kasparov2003')[0], next('kasparov2003')[2]]).toEqual(['Ng3', 'Nf5'])
    // "Fischer: 11...Ca4"; "Karpov: 24.Ba7".
    expect(next('fischer')[0]).toBe('Na4')
    expect(next('karpov')[0]).toBe('Ba7')
  })
})
