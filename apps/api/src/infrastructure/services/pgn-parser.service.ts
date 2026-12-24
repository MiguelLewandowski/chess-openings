import { Injectable } from '@nestjs/common'
import { parse } from '@mliebelt/pgn-parser'
import { ChessWrapper } from '../chess'
import { normalizeAlternatives } from '../move-alternatives'
import { parseLanguage, readAlternativeTags, readLessonPromise, readShareTag, readSourceTag, type AlternativeTags, type IPgnParser, type ParsedNode, type ParsedChapter, type MoveSource, type VisualMarkers } from '@chess-openings/domain'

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
  commentDiag?: PgnCommentDiag
  commentAfter?: string
  variations?: PgnMove[][]
}

interface PgnGame {
  tags?: Record<string, string>
  gameComment?: { comment?: string }
  moves: PgnMove[]
}

@Injectable()
export class PgnParserService implements IPgnParser {
  parseStudy(pgnString: string): ParsedChapter[] {
    const games = parse(pgnString, { startRule: 'games' }) as PgnGame[]

    return games.map((game, index) => {
      const tags = game.tags ?? {}
      const setupFen = tags.FEN || ChessWrapper.STARTING_FEN
      const initialFen = ChessWrapper.isValidFen(setupFen) ? setupFen : ChessWrapper.STARTING_FEN
      return {
        // Lichess exports "Study: Chapter" as Event and the chapter alone as ChapterName.
        title: tags.ChapterName || tags.Event || `Chapter ${index + 1}`,
        studyName: tags.StudyName || undefined,
        // Not a standard PGN tag: the lesson-author writes it, and so can a person by hand.
        language: tags.Language ? (parseLanguage(tags.Language) ?? undefined) : undefined,
        sourceKey: tags.LessonKey?.trim() || undefined,
        quickStart: tags.Module === 'quick-start',
        promise: readLessonPromise(tags.Promise),
        studentColor: this.studentColor(tags.Orientation, initialFen),
        intro: game.gameComment?.comment?.trim() ?? '',
        initialFen,
        rootNodes: this.buildTree(game.moves, initialFen),
      }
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

  private buildTree(movesAst: PgnMove[], currentFen: string, isMainLine = true): ParsedNode[] {
    if (!movesAst || movesAst.length === 0) return []
    return this.processSequence(movesAst, currentFen, isMainLine)
  }

  private processSequence(sequence: PgnMove[], startFen: string, mainLineFlag: boolean): ParsedNode[] {
    if (sequence.length === 0) return []

    const moveObj = sequence[0]
    const san = moveObj.notation.notation
    const playResult = ChessWrapper.playMove(startFen, san)
    if (!playResult) return []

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
      node.children.push(...this.processSequence(nextInSequence, playResult.newFen, mainLineFlag))
    }

    const siblings = [node]
    if (moveObj.variations) {
      for (const variation of moveObj.variations) {
        siblings.push(...this.processSequence(variation, startFen, false))
      }
    }

    return siblings
  }

  private readSource(tag: string | undefined, fenBefore: string, san: string): MoveSource | null {
    try {
      return readSourceTag(tag)
    } catch (error) {
      const [, side, , , , number] = fenBefore.split(' ')
      const reason = error instanceof Error ? error.message : String(error)
      throw new Error(`Marca [%src] ilegível no lance ${number}${side === 'w' ? '.' : '...'} ${san}: ${reason}. Veio "${tag}".`)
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
