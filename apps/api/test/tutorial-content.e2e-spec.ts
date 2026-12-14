import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Chess, type Square } from 'chess.js'
import type { ParsedChapter, ParsedNode } from '@chess-openings/domain'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'

// The tutorial teaches how the pieces move, and every move it accepts is praised ("Isso!"). None
// of them may leave the moved piece where the other side takes it for free: a beginner copies
// what the first lesson praises. The check reads the PGN through the importer's own parser, so
// it sees the same tree (main line and variations) the app stores.

interface HangingMove {
  chapter: string
  san: string
  square: string
}

function hangingMoves(chapters: ParsedChapter[]): HangingMove[] {
  const found: HangingMove[] = []
  for (const chapter of chapters) {
    const student = chapter.studentColor === 'WHITE' ? 'w' : 'b'
    const walk = (nodes: ParsedNode[], fenBefore: string) => {
      for (const node of nodes) {
        const move = new Chess(fenBefore).move(node.san)
        const board = new Chess(node.fen)
        const them = student === 'w' ? 'b' : 'w'
        if (move.color === student && move.piece !== 'k') {
          const to = move.to as Square
          if (board.isAttacked(to, them) && !board.isAttacked(to, student)) {
            found.push({ chapter: chapter.title, san: node.san, square: to })
          }
        }
        walk(node.children, node.fen)
      }
    }
    walk(chapter.rootNodes, chapter.initialFen)
  }
  return found
}

const parser = new PgnParserService()

describe('tutorial content (content/primeiros-passos.pgn)', () => {
  it('never accepts a move that leaves the moved piece en prise', () => {
    const pgn = readFileSync(resolve(__dirname, '../../../content/primeiros-passos.pgn'), 'utf8')
    const chapters = parser.parseStudy(pgn)
    expect(chapters.length).toBeGreaterThan(0)
    expect(hangingMoves(chapters)).toEqual([])
  })

  it('catches the old rook and bishop exercises (golden fixture: the black king took the piece)', () => {
    const old = `[Event "A torre | Prática"]
[ChapterName "A torre | Prática: capture e mova"]
[Orientation "white"]
[SetUp "1"]
[FEN "6k1/p7/8/8/8/8/8/R3K3 w - - 0 1"]

1. Rxa7 Kf8 2. Rb7 (2. Re7) (2. Rf7+) (2. Rg7) *

[Event "O bispo | Prática"]
[ChapterName "O bispo | Prática: capture e mova"]
[Orientation "white"]
[SetUp "1"]
[FEN "7k/8/8/6p1/8/8/8/2B1K3 w - - 0 1"]

1. Bxg5 Kg7 2. Bf4 (2. Bh6+) (2. Bf6+) *
`
    expect(hangingMoves(parser.parseStudy(old)).map((m) => m.san)).toEqual(['Re7', 'Rf7+', 'Rg7', 'Bh6+', 'Bf6+'])
  })
})
