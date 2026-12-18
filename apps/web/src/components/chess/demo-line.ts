import type { ExerciseMove } from '@/store/GameStore'
import type { Messages } from '@/i18n/messages'

type DemoComments = Messages['home']['demo']['comments']

// The start of the Bishop's Opening, as the lesson in the catalog teaches it. The demo is not a
// course, so its comments are interface text, in the visitor's language.
export function demoLine(comments: DemoComments): ExerciseMove[] {
  return [
    {
      id: 'd1', san: 'e4', parentId: null, isOpponentResponse: false,
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      coachInsights: { comment: comments.e4 },
      visualMarkers: null,
    },
    {
      id: 'd2', san: 'e5', parentId: 'd1', isOpponentResponse: true,
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      coachInsights: { comment: comments.e5 },
      visualMarkers: null,
    },
    {
      id: 'd3', san: 'Bc4', parentId: 'd2', isOpponentResponse: false,
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2',
      coachInsights: { comment: comments.bc4 },
      visualMarkers: { arrows: ['Gc4f7'], circles: ['Gf7'] },
    },
    {
      id: 'd4', san: 'Nf6', parentId: 'd3', isOpponentResponse: true,
      fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
      coachInsights: { comment: comments.nf6 },
      visualMarkers: { arrows: ['Rf6e4'], circles: [] },
    },
    {
      id: 'd5', san: 'd3', parentId: 'd4', isOpponentResponse: false,
      fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/3P4/PPP2PPP/RNBQK1NR b KQkq - 0 3',
      coachInsights: { comment: comments.d3 },
      visualMarkers: { arrows: ['Gd3e4'], circles: [] },
    },
  ]
}

// The practice replays the line without its comments, like the lessons do.
export const withoutComments = (line: ExerciseMove[]) => line.map((move) => ({ ...move, coachInsights: null, visualMarkers: null }))
