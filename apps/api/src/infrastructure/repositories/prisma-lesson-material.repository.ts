import { Injectable } from '@nestjs/common'
import { boardKey, EXCERPTS_BY_BOARD, EXCERPTS_BY_WORDS, popularMistakes, sideToMove, type EngineNote, type ExcerptQuestion, type FoundExcerpt, type ILessonMaterialRepository, type MoveAlternatives, type PopularMove, type PositionNotes } from '@chess-openings/domain'
import { lectureSearch, type LectureHit } from '../assistant/search/lecture-search'
import { ChessWrapper } from '../chess'
import { PrismaService } from '../prisma.service'

interface CourseMove {
  board: string
  san: string
  absoluteCp: number | null
  share: number | null
  alternatives: MoveAlternatives | null
}

// `also` is up to 0.3 of a pawn from the course's move, and nobody kept on which side: playable.
const AS_GOOD_CP = 20

@Injectable()
export class PrismaLessonMaterialRepository implements ILessonMaterialRepository {
  constructor(private readonly prisma: PrismaService) {}

  // The notebook first; where it has nothing, what the lesson's own moves already know.
  async positionNotes(lessonId: string, fen: string, boards: readonly string[]): Promise<PositionNotes> {
    const [rows, moves] = await Promise.all([this.prisma.lessonEngineNote.findMany({ where: { position: { in: [...boards] } } }), this.movesOf(lessonId)])
    const notes = new Map(rows.map((row) => [row.position, row.lines as unknown as EngineNote[]]))
    for (const move of moves) {
      if (boards.includes(move.board) && !notes.has(move.board)) {
        const known = notesOf(move)
        if (known.length > 0) notes.set(move.board, known)
      }
    }
    return { notes, popular: popularAt(moves.filter((move) => move.board === boardKey(fen))) }
  }

  async findExcerpts({ course, question, fen }: ExcerptQuestion): Promise<{ byBoard: FoundExcerpt[]; byWords: FoundExcerpt[] }> {
    // The words with their times are most of the weight: they come only for the excerpts found.
    const excerpts = await this.prisma.lectureExcerpt.findMany({ where: { course }, orderBy: { key: 'asc' }, select: { id: true, title: true, url: true, startsAt: true, text: true, boards: true } })
    if (excerpts.length === 0) return { byBoard: [], byWords: [] }
    const { search } = lectureSearch(excerpts)
    const byBoard = search({ question, fen, limit: EXCERPTS_BY_BOARD })
    const byWords = search({ question, limit: EXCERPTS_BY_WORDS })

    const ids = [...new Set([...byBoard, ...byWords].map(({ excerpt }) => excerpt.id))]
    const rows = await this.prisma.lectureExcerpt.findMany({ where: { id: { in: ids } }, select: { id: true, words: true } })
    const spoken = new Map(rows.map(({ id, words }) => [id, (words as [number, string, number][]).map(([at, word, sure]) => ({ at, word, sure: sure === 1 }))]))
    const withWords = ({ excerpt, ...hit }: LectureHit<(typeof excerpts)[number]>): FoundExcerpt => ({ ...hit, excerpt: { ...excerpt, words: spoken.get(excerpt.id) ?? [] } })
    return { byBoard: byBoard.map(withWords), byWords: byWords.map(withWords) }
  }

  private async movesOf(lessonId: string): Promise<CourseMove[]> {
    const exercises = await this.prisma.exercise.findMany({
      where: { lessonId, retiredAt: null },
      select: { initialFen: true, moves: { select: { id: true, parentId: true, san: true, fen: true, absoluteCp: true, share: true, alternatives: true } } },
    })
    return exercises.flatMap(({ initialFen, moves }) => {
      const after = new Map(moves.map((move) => [move.id, move.fen]))
      return moves.map(({ san, absoluteCp, share, alternatives, parentId }) => ({
        board: boardKey((parentId && after.get(parentId)) || (initialFen ?? ChessWrapper.STARTING_FEN)),
        san,
        absoluteCp,
        share,
        alternatives: alternatives as MoveAlternatives | null,
      }))
    })
  }
}

// The course's move, the ones as good and the popular mistakes with the line that punishes them.
function notesOf({ board, san, absoluteCp, alternatives }: CourseMove): EngineNote[] {
  if (absoluteCp === null || !alternatives) return []
  const worse = (cp: number) => absoluteCp + (sideToMove(board) === 'w' ? -cp : cp)
  return [
    { san: [san], cp: absoluteCp, mate: null },
    ...alternatives.also.map((move) => ({ san: [move.san], cp: worse(AS_GOOD_CP), mate: null })),
    ...popularMistakes(alternatives).map((move) => ({ san: [move.san, ...move.line], cp: worse(Math.round(move.loss * 100)), mate: null })),
  ]
}

function popularAt(moves: CourseMove[]): PopularMove[] {
  const shares = new Map<string, number>()
  for (const { san, share, alternatives } of moves) {
    if (share !== null) shares.set(san, share)
    if (alternatives) for (const other of [...alternatives.also, ...popularMistakes(alternatives)]) shares.set(other.san, other.share)
  }
  return [...shares].map(([san, share]) => ({ san, share })).sort((a, b) => b.share - a.share)
}
