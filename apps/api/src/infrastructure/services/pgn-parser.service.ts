import { Injectable } from '@nestjs/common'
import { parse } from '@mliebelt/pgn-parser'
import { ChessWrapper } from '../chess'
import { normalizeAlternatives } from '../move-alternatives'
import { CHALLENGE_TAGS, ChallengeError, StudyFileError, buildChallenge, isChallengeTitle, parseLanguage, readAlternativeTags, readLessonNext, readLessonPart, readLessonPromise, readShareTag, readSourceTag, readTakeaway, type AlternativeTags, type Challenge, type IPgnParser, type DraftMove, type ParsedNode, type ParsedChapter, type MoveSource, type VisualMarkers } from '@chess-openings/domain'
import { ChessChallengeBoard } from './chess-challenge-board.service'

// `also`, `miss`, `slip`, `why`, `share` and `src` are not standard commands: they are the course's
// own (see writeAlternativeTags, writeShareTag and writeSourceTag in the domain).
interface PgnCommentDiag extends AlternativeTags {
  comment?: string
  colorArrows?: string[]
  colorFields?: string[]
  cal?: string | string[]
  csl?: string | string[]
  share?: string
  src?: string
}

interface PgnMove {
  notation: { notation: string }
  nag?: string[] | null
  commentDiag?: PgnCommentDiag
  commentAfter?: string
  variations?: PgnMove[][]
}

interface PgnGame {
  tags?: Record<string, string>
  gameComment?: { comment?: string; colorArrows?: string[]; colorFields?: string[] }
  moves: PgnMove[]
}

// Where the main line ends.
function endOf(nodes: ParsedNode[]): string | undefined {
  const main = nodes.find((node) => node.isMainLine) ?? nodes[0]
  return main && (endOf(main.children) ?? main.fen)
}

@Injectable()
export class PgnParserService implements IPgnParser {
  private readonly board = new ChessChallengeBoard()

  parseStudy(pgnString: string): ParsedChapter[] {
    const games = parse(pgnString, { startRule: 'games' }) as PgnGame[]

    const problems: string[] = []
    const chapters = games.map((game, index) => {
      const tags = game.tags ?? {}
      // Lichess exports "Study: Chapter" as Event and the chapter alone as ChapterName.
      const title = tags.ChapterName || tags.Event || `Chapter ${index + 1}`
      const report = (problem: string) => problems.push(`capítulo ${index + 1} ("${title}"): ${problem}`)
      const initialFen = tags.FEN || ChessWrapper.STARTING_FEN
      const impossible = ChessWrapper.fenProblem(initialFen)
      if (impossible) report(`posição impossível: ${impossible}`)
      const studentColor = this.studentColor(tags.Orientation, initialFen)
      const rootNodes = impossible ? [] : this.buildTree(game.moves, initialFen, report)
      return {
        title,
        studyName: tags.StudyName || undefined,
        // Not a standard PGN tag: the lesson-author writes it, and so can a person by hand.
        language: tags.Language ? (parseLanguage(tags.Language) ?? undefined) : undefined,
        sourceKey: tags.LessonKey?.trim() || undefined,
        quickStart: tags.Module === 'quick-start',
        part: this.orReport(report, () => readLessonPart(tags.Part)),
        promise: readLessonPromise(tags.Promise),
        next: impossible ? undefined : this.orReport(report, () => readLessonNext({ next: tags.Next, reply: tags.NextReply, otherwise: tags.NextElse }, { fen: endOf(rootNodes) ?? initialFen, side: studentColor }, this.board)),
        takeaway: this.orReport(report, () => readTakeaway(tags.Takeaway)),
        studentColor,
        intro: game.gameComment?.comment?.trim() ?? '',
        initialFen,
        rootNodes,
        challenge: impossible ? undefined : this.readChallenge(game, { title, initialFen, studentColor }, report),
      }
    })
    if (problems.length > 0) throw new StudyFileError(problems)
    return chapters
  }

  private readChallenge(game: PgnGame, chapter: Pick<ParsedChapter, 'title' | 'initialFen' | 'studentColor'>, report: (problem: string) => void): Challenge | undefined {
    const tags = game.tags ?? {}
    if (!tags.Challenge && !isChallengeTitle(chapter.title)) return undefined
    return this.orReport(report, () => {
      if (!isChallengeTitle(chapter.title)) throw new ChallengeError('tem [Challenge], mas o nome do capítulo não é "<lição> | Desafio N"')
      const { comment, colorArrows, colorFields } = game.gameComment ?? {}
      return buildChallenge(
        {
          tags: Object.fromEntries(CHALLENGE_TAGS.flatMap((tag) => (tags[tag] === undefined ? [] : [[tag, tags[tag]]]))),
          fen: chapter.initialFen,
          side: chapter.studentColor,
          ask: comment ?? '',
          marks: colorArrows?.length || colorFields?.length ? { arrows: colorArrows ?? [], circles: colorFields ?? [] } : null,
          moves: this.draftMoves(game.moves, chapter.initialFen),
        },
        this.board,
      )
    })
  }

  private orReport<T>(report: (problem: string) => void, read: () => T): T | undefined {
    try {
      return read()
    } catch (error) {
      if (!(error instanceof ChallengeError)) throw error
      report(error.message)
      return undefined
    }
  }

  // The first moves of the chapter, by their standard SAN; one that cannot be played is already
  // reported by the tree.
  private draftMoves(moves: PgnMove[], fen: string): DraftMove[] {
    const [main, ...rest] = moves
    if (!main) return []
    const branches = [{ move: main, more: rest.length > 0 }, ...(main.variations ?? []).map((v) => ({ move: v[0], more: v.length > 1 }))]
    return branches.flatMap(({ move, more }) => {
      const played = ChessWrapper.playMove(fen, move.notation.notation)
      if (!played) return []
      const comment = (move.commentDiag?.comment ?? move.commentAfter ?? '').trim()
      return [{ san: played.moveDetails.san, comment, mistake: (move.nag ?? []).some((nag) => nag === '$2' || nag === '$4'), extras: more || this.extractMarkers(move, comment) !== null }]
    })
  }

  // The board orientation the author chose on Lichess is the side the student plays.
  // Without it, the student is whoever moves first (true for cards, which start on the
  // student's move, and for White repertoires from the initial position).
  private studentColor(orientation: string | undefined, initialFen: string): 'WHITE' | 'BLACK' {
    if (orientation?.toLowerCase() === 'black') return 'BLACK'
    if (orientation?.toLowerCase() === 'white') return 'WHITE'
    return initialFen.split(' ')[1] === 'b' ? 'BLACK' : 'WHITE'
  }

  private buildTree(movesAst: PgnMove[], currentFen: string, report: (problem: string) => void): ParsedNode[] {
    if (!movesAst || movesAst.length === 0) return []
    return this.processSequence(movesAst, currentFen, true, report)
  }

  private processSequence(sequence: PgnMove[], startFen: string, mainLineFlag: boolean, report: (problem: string) => void): ParsedNode[] {
    if (sequence.length === 0) return []

    const moveObj = sequence[0]
    const san = moveObj.notation.notation
    const playResult = ChessWrapper.playMove(startFen, san)
    if (!playResult) {
      report(`lance impossível: ${moveNumber(startFen)} ${san}`)
      return []
    }

    // @mliebelt/pgn-parser surfaces the same comment in both commentDiag.comment
    // and commentAfter, so concatenating them duplicated the text. Use one field
    // for the prose (prefer commentDiag), but keep both when scanning for markers.
    const rawComment = moveObj.commentDiag?.comment ?? moveObj.commentAfter ?? ''
    const markerSource = `${moveObj.commentDiag?.comment ?? ''} ${moveObj.commentAfter ?? ''}`
    const cleanComment = rawComment.replace(/\[%(cal|csl)\s+[^\]]+\]/g, '').trim()
    const visualMarkers = this.extractMarkers(moveObj, markerSource)
    const alternatives = readAlternativeTags(moveObj.commentDiag ?? {})

    const node: ParsedNode = {
      id: Math.random().toString(36).substring(7),
      san,
      fen: playResult.newFen,
      player: playResult.moveDetails.color === 'w' ? 'WHITE' : 'BLACK',
      originalComment: cleanComment,
      visualMarkers,
      alternatives: alternatives && normalizeAlternatives(startFen, alternatives),
      share: readShareTag(moveObj.commentDiag?.share),
      source: this.readSource(moveObj.commentDiag?.src, startFen, san),
      isMainLine: mainLineFlag,
      children: [],
      pieceMoved: playResult.moveDetails.piece,
      capturedPiece: playResult.moveDetails.captured,
      isCheck: playResult.moveDetails.san.includes('+') || playResult.moveDetails.san.includes('#'),
    }

    const nextInSequence = sequence.slice(1)
    if (nextInSequence.length > 0) {
      node.children.push(...this.processSequence(nextInSequence, playResult.newFen, mainLineFlag, report))
    }

    const siblings = [node]
    if (moveObj.variations) {
      for (const variation of moveObj.variations) {
        siblings.push(...this.processSequence(variation, startFen, false, report))
      }
    }

    return siblings
  }

  private readSource(tag: string | undefined, fenBefore: string, san: string): MoveSource | null {
    try {
      return readSourceTag(tag)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw new Error(`Marca [%src] ilegível no lance ${moveNumber(fenBefore)} ${san}: ${reason}. Veio "${tag}".`)
    }
  }

  private extractMarkers(moveObj: PgnMove, fullComment: string): VisualMarkers | null {
    const markers: VisualMarkers = { arrows: [], circles: [] }
    let hasMarkers = false

    const calMatches = fullComment.match(/\[%cal\s+([^\]]+)\]/g)
    if (calMatches) {
      hasMarkers = true
      calMatches.forEach(m => {
        const inner = m.match(/\[%cal\s+([^\]]+)\]/)?.[1]
        if (inner) markers.arrows.push(...inner.split(',').map(s => s.trim()))
      })
    } else if ((moveObj.commentDiag?.colorArrows?.length ?? 0) > 0) {
      hasMarkers = true
      markers.arrows.push(...moveObj.commentDiag!.colorArrows!)
    }

    const cslMatches = fullComment.match(/\[%csl\s+([^\]]+)\]/g)
    if (cslMatches) {
      hasMarkers = true
      cslMatches.forEach(m => {
        const inner = m.match(/\[%csl\s+([^\]]+)\]/)?.[1]
        if (inner) markers.circles.push(...inner.split(',').map(s => s.trim()))
      })
    } else if ((moveObj.commentDiag?.colorFields?.length ?? 0) > 0) {
      hasMarkers = true
      markers.circles.push(...moveObj.commentDiag!.colorFields!)
    }

    return hasMarkers ? markers : null
  }
}

// "3." for White's move, "3..." for Black's.
function moveNumber(fen: string): string {
  const [, side, , , , number] = fen.split(' ')
  return `${number}${side === 'w' ? '.' : '...'}`
}
