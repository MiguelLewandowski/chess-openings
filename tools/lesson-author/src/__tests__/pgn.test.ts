import { describe, expect, it } from 'vitest'
import { allNodes, mainline, readChapters, studentColorOf } from '../pgn/read'
import { writePgn } from '../pgn/write'
import { STARTING_FEN } from '../chess/types'
import { ENGLISH_PGN } from './helpers'

describe('readChapters', () => {
  const [chapter] = readChapters(ENGLISH_PGN)

  it('should take the chapter name and the student color from the Lichess headers', () => {
    expect(chapter.title).toBe('Linha principal')
    expect(chapter.studentColor).toBe('w')
  })

  it('should keep the main line and the variations apart', () => {
    expect(mainline(chapter).map((n) => n.san)).toEqual(['c4', 'e5', 'g3', 'Nf6', 'Bg2', 'd5'])
    const variation = allNodes(chapter.roots).find((n) => n.san === 'Nc3')
    expect(variation?.mainline).toBe(false)
    expect(variation?.children[0].san).toBe('Nf6')
  })

  it('should separate the comment from the arrows', () => {
    const c4 = mainline(chapter)[0]
    expect(c4.authorComment).toBe('Controla d5')
    expect(c4.authorArrows).toEqual(['Gc4d5'])
  })

  it('should fall back to the side to move when there is no orientation', () => {
    expect(studentColorOf(undefined, 'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq - 0 1')).toBe('b')
    expect(studentColorOf('black', STARTING_FEN)).toBe('b')
  })
})

describe('writePgn', () => {
  it('should write the course language in a [Language] header, which the app importer reads', () => {
    const chapter = { title: 'Main line', studentColor: 'w' as const, initialFen: STARTING_FEN, roots: [], notes: new Map() }
    expect(writePgn([{ ...chapter, language: 'en' }])).toContain('[Language "en"]')
    // Portuguese is the importer's default: no header, as before.
    expect(writePgn([chapter])).not.toContain('[Language')
  })

  it('should round-trip moves, variations, comments, markers and headers', () => {
    const [chapter] = readChapters(ENGLISH_PGN)
    const nodes = mainline(chapter)
    const notes = new Map([
      [nodes[0].id, { text: 'Controlamos d5 {sem chaves}', arrows: ['Gc4d5'], highlights: ['Rd5'] }],
      [nodes[1].id, { text: 'As pretas ocupam o centro.', arrows: [], highlights: [] }],
    ])
    const pgn = writePgn([
      { title: 'Linha principal', studentColor: 'b', initialFen: STARTING_FEN, roots: chapter.roots, notes, trailingComment: 'Plano: jogar b4.' },
    ])

    const [back] = readChapters(pgn)
    expect(back.title).toBe('Linha principal')
    expect(back.studentColor).toBe('b')
    expect(mainline(back).map((n) => n.san)).toEqual(mainline(chapter).map((n) => n.san))
    expect(allNodes(back.roots).some((n) => n.san === 'Nc3' && !n.mainline)).toBe(true)
    expect(mainline(back)[0].authorComment).toBe('Controlamos d5 sem chaves')
    expect(mainline(back)[0].authorArrows).toEqual(['Gc4d5'])
    expect(mainline(back)[0].authorHighlights).toEqual(['Rd5'])
    expect(pgn).toContain('{Plano: jogar b4.}')
  })

  // Case from the Evans Gambit sample: the last main-line move (10...Nf6) has an
  // alternative (10...d6), and a comment written after the closing parenthesis makes the
  // PGN reader open an empty extra game, which the app's importer rejects.
  it('should keep the plan inside the chapter when the last main-line move has a variation', () => {
    const source = `[Event "Gambito Evans"]
[Orientation "white"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O dxc3 8. Qb3 Qe7
9. Nxc3 Bxc3 10. Qxc3 Nf6 (10... d6) *
`
    const [chapter] = readChapters(source)
    const nodes = mainline(chapter)
    const last = nodes[nodes.length - 1]
    const variation = allNodes(chapter.roots).find((n) => n.san === 'd6' && !n.mainline)!
    const notes = new Map([
      [last.id, { text: 'O lance certo.', arrows: ['Rf6e4'], highlights: [] }],
      [variation.id, { text: 'Esse é o erro.', arrows: [], highlights: ['Rg7'] }],
    ])
    const trapFen = 'r1b1k1nr/ppp1qppp/2np4/8/2B1P3/2Q2N2/P4PPP/R1B2RK1 w kq - 0 11'
    const trap = readChapters(`[Event "Armadilha"]\n[SetUp "1"]\n[FEN "${trapFen}"]\n\n11. Qxg7 Qf6 12. Bxf7+ *\n`)[0]

    const pgn = writePgn([
      { title: 'Gambito Evans Aceito', studentColor: 'w', initialFen: STARTING_FEN, roots: chapter.roots, notes, trailingComment: 'Plano: 11.Ba3 e depois e5.' },
      { title: 'Armadilha: 10...d6?', studentColor: 'w', initialFen: trapFen, roots: trap.roots, notes: new Map(), preComment: 'O que a gente joga?' },
    ])

    const back = readChapters(pgn)
    expect(back.map((c) => c.title)).toEqual(['Gambito Evans Aceito', 'Armadilha: 10...d6?'])
    expect(back.every((c) => c.roots.length > 0)).toBe(true)
    expect(mainline(back[0]).map((n) => n.san)).toEqual(nodes.map((n) => n.san))
    expect(allNodes(back[0].roots).some((n) => n.san === 'd6' && !n.mainline)).toBe(true)
    expect(mainline(back[0]).at(-1)?.authorComment).toContain('Plano: 11.Ba3 e depois e5.')
    expect(pgn).not.toMatch(/\)\s*\{Plano/)
  })

  it('should write the setup headers for a chapter that starts mid-game', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/2P5/8/PP1PPPPP/RNBQKBNR w KQkq - 0 2'
    const pgn = writePgn([{ title: 'Cartão', studentColor: 'w', initialFen: fen, roots: [], notes: new Map(), preComment: 'O que jogar?' }])
    expect(pgn).toContain('[SetUp "1"]')
    expect(pgn).toContain(`[FEN "${fen}"]`)
    expect(pgn).toContain('{O que jogar?}')
  })

  it('should round-trip the moves as good as ours, the popular mistakes and how often a move is played', () => {
    const [chapter] = readChapters(ENGLISH_PGN)
    const last = mainline(chapter)[4]
    const alternatives = {
      also: [{ san: 'd3', share: 0.21 }],
      miss: [{ san: 'f4', share: 0.08, loss: 1.3, line: ['exf4', 'gxf4', 'Qh4#'], why: 'Abre a diagonal do rei: a dama dá mate em h4, sem defesa, com o bispo a proteger.' }],
      slip: [{ san: 'h4', share: 0.06, loss: 0.5, line: ['d5'] }],
    }
    const notes = new Map([
      [mainline(chapter)[0].id, { text: '', arrows: [], highlights: [], alternatives: { also: [{ san: 'e4', share: 0.5 }], miss: [] } }],
      [mainline(chapter)[1].id, { text: '', arrows: [], highlights: [], share: 0.45 }],
      [last.id, { text: 'O bispo olha a diagonal.', arrows: ['Gg2d5'], highlights: [], alternatives }],
    ])
    const pgn = writePgn([{ title: 'x', studentColor: 'w', initialFen: STARTING_FEN, roots: chapter.roots, notes }])

    const back = mainline(readChapters(pgn)[0])
    expect(back[0].alternatives).toEqual({ also: [{ san: 'e4', share: 0.5 }], miss: [] })
    expect(back[0].authorComment).toBe('')
    expect(back.map((n) => n.share)).toEqual([null, 0.45, null, null, null, null])
    expect(back[4].alternatives).toEqual(alternatives)
    expect(back[4].authorComment.replace(/\s+/g, ' ')).toBe('O bispo olha a diagonal.')
    expect(back[1].alternatives).toBeNull()
  })
})
