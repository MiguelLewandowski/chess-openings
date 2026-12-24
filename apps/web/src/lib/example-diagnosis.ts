import { DiagnoseOpenings, type CatalogCourse, type GameResult, type OpeningDiagnosis, type PieceColor, type PlayedGame } from '@chess-openings/domain'

// The example of the landing page: an invented 1500 player whose games go through the real
// diagnosis. So nobody's games are on display, and the example can only say what the diagnosis
// itself would say (the test checks that its weakness is a proven one).

const FRENCH_ADVANCE = ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6']

const EXAMPLE_COURSE: CatalogCourse = {
  slug: 'defesa-francesa',
  name: 'Defesa Francesa',
  family: null,
  style: null,
  language: 'pt',
  studentColor: 'black',
  lessons: [{ id: 'exemplo', number: 1, title: 'Variante do Avanço', lines: [FRENCH_ADVANCE, ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5']], open: true }],
}

interface Batch {
  family: string
  color: PieceColor
  moves: string[]
  win: number
  draw: number
  loss: number
}

const BATCHES: Batch[] = [
  // 48 Frenches, 14 points: 29% where even opponents predict 50%.
  { family: 'French Defense', color: 'black', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'Bd7'], win: 5, draw: 1, loss: 15 },
  { family: 'French Defense', color: 'black', moves: FRENCH_ADVANCE, win: 7, draw: 3, loss: 17 },
  { family: 'Italian Game', color: 'white', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], win: 23, draw: 4, loss: 21 },
  { family: 'Sicilian Defense', color: 'white', moves: ['e4', 'c5', 'Nf3', 'd6'], win: 15, draw: 2, loss: 14 },
  { family: "Queen's Gambit Declined", color: 'black', moves: ['d4', 'd5', 'c4', 'e6'], win: 11, draw: 3, loss: 12 },
]

const gamesOf = ({ family, color, moves, ...results }: Batch): PlayedGame[] =>
  (['win', 'draw', 'loss'] as const).flatMap((result: GameResult) =>
    Array.from({ length: results[result] }, (_, i) => ({
      id: `${family}-${moves.length}-${result}-${i}`,
      url: null,
      playedAt: '2026-12-01T12:00:00.000Z',
      speed: 'rapid' as const,
      playerColor: color,
      playerRating: 1500,
      opponentRating: 1500,
      result,
      opening: { family, name: family, eco: null },
      moves,
      evalCpAfterOpening: null,
    })),
  )

const source = { recentGames: async () => ({ games: BATCHES.flatMap(gamesOf), complete: true }) }

export function exampleDiagnosis(): Promise<OpeningDiagnosis> {
  return new DiagnoseOpenings({ lichess: source, chesscom: source }).execute({
    platform: 'lichess',
    username: 'exemplo',
    maxGames: 200,
    speeds: ['rapid'],
    catalog: [EXAMPLE_COURSE],
  })
}
