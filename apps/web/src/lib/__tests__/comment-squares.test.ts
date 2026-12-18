import { describe, expect, it } from 'vitest'
import { commentHighlights, findSquareMentions, splitBySquares } from '@/lib/comment-squares'

const squaresOf = (text: string) => findSquareMentions(text).flatMap((m) => m.squares)
const marked = (text: string) => findSquareMentions(text).map((m) => text.slice(m.start, m.end))

describe('findSquareMentions: squares and moves', () => {
  it('finds bare squares in a lesson comment (Primeiros passos)', () => {
    const text = 'O rei preto andou. Agora avance o mesmo peão só uma casa: o peão de c4 o protege.'
    expect(squaresOf(text)).toEqual(['c4'])
  })

  it('finds every square of a London comment, in order', () => {
    const text = 'As pretas respondem no espelho: o peão de d5 trava o nosso d4 e disputa e4 e c4.'
    expect(squaresOf(text)).toEqual(['d5', 'd4', 'e4', 'c4'])
  })

  it('reads Portuguese piece moves, marking the whole move and pointing at its square', () => {
    const text = 'Ainda faltam o bispo de f1 sair e o roque; o Cf3 já fica pronto para saltar a e5.'
    expect(marked(text)).toEqual(['f1', 'Cf3', 'e5'])
    expect(squaresOf(text)).toEqual(['f1', 'f3', 'e5'])
  })

  it('reads English, Spanish and Portuguese letters, captures, checks and disambiguation', () => {
    expect(squaresOf('Nf3 and Bxf7+ win, then Qh5#.')).toEqual(['f3', 'f7', 'h5'])
    expect(squaresOf('El Ae4 y el Cbd2 sostienen la Txe8.')).toEqual(['e4', 'd2', 'e8'])
    expect(squaresOf('Depois Th1 e R1e2.')).toEqual(['h1', 'e2'])
    expect(squaresOf('e8=D+ coroa.')).toEqual(['e8'])
    expect(marked('e8=D+ coroa.')).toEqual(['e8=D+'])
  })

  it('skips the move number and keeps only the square of "3...Bd6"', () => {
    const text = 'Recuamos para g3, a resposta típica a 3...Bd6: o bispo segue vivo.'
    expect(marked(text)).toEqual(['g3', 'Bd6'])
    expect(squaresOf(text)).toEqual(['g3', 'd6'])
  })

  it('reads a line of moves with numbers and pawn captures', () => {
    const text = 'depois de 7.axb5 Bxb5 8.bxc4 dxc4, o peão de c4 fica isolado'
    expect(marked(text)).toEqual(['axb5', 'Bxb5', 'bxc4', 'dxc4', 'c4'])
    expect(squaresOf(text)).toEqual(['b5', 'b5', 'c4', 'c4', 'c4'])
  })

  it('reads squares joined by a dash or a slash', () => {
    expect(squaresOf('fechado atrás da cadeia d5-e6: é o futuro bispo ruim')).toEqual(['d5', 'e6'])
    expect(squaresOf('d4/e4')).toEqual(['d4', 'e4'])
  })

  it('has no square in castling', () => {
    expect(findSquareMentions('As pretas rocam: O-O e depois O-O-O.')).toEqual([])
  })

  it('reads the squares that survive the words notation ("cavalo para f3")', () => {
    expect(squaresOf('3. cavalo para f3, com xeque')).toEqual(['f3'])
  })

  // Known broken cases: they look like squares but are not, and must stay unmarked.
  it('rejects squares glued to letters or digits', () => {
    expect(findSquareMentions('h3ll')).toEqual([])
    expect(findSquareMentions('pa1 e a1b')).toEqual([])
    expect(findSquareMentions('o modelo A4 custa 1e4 reais, rating 1600')).toEqual([])
    expect(findSquareMentions('e2e4')).toEqual([])
  })

  it('does not read move numbers, values or percentages as squares', () => {
    const text = 'As outras peças valem mais: o cavalo 3, o bispo 3, a torre 5 e a dama 9 (3% dos mestres).'
    expect(findSquareMentions(text)).toEqual([])
  })

  it('does not read the PGN arrows of a raw comment ([%cal Gc4f7])', () => {
    expect(squaresOf('Ataque em f7. [%cal Gc4f7] [%csl Rh7]')).toEqual(['f7'])
  })
})

describe('findSquareMentions: files', () => {
  const file = (letter: string) => ['1', '2', '3', '4', '5', '6', '7', '8'].map((rank) => `${letter}${rank}`)

  it('reads "a coluna h" as the whole h-file', () => {
    const text = 'Se as pretas trocarem, o peão de h2 recaptura e a coluna h se abre para a nossa torre.'
    const mentions = findSquareMentions(text)
    expect(mentions.map((m) => m.kind)).toEqual(['square', 'file'])
    expect(mentions[1].squares).toEqual(file('h'))
    expect(marked(text)).toEqual(['h2', 'coluna h'])
  })

  it('reads the Spanish columna and the English e-file', () => {
    expect(findSquareMentions('La columna d está abierta.')[0].squares).toEqual(file('d'))
    expect(marked('The rook takes the e-file.')).toEqual(['e-file'])
  })

  it('reads "coluna e" and "coluna a" only when the sentence stops there', () => {
    expect(marked('Re1+ {Xeque pela coluna e: o rei branco não tem casa.')).toEqual(['Re1+', 'coluna e'])
    expect(marked('sem a torre sair da coluna a.')).toEqual(['coluna a'])
  })

  it('reads "coluna e" and "coluna a" when the text describes the file or its pawns', () => {
    expect(marked('o c3 continua apoiando d4 e a coluna e fica semiaberta para nós')).toEqual(['c3', 'd4', 'coluna e'])
    expect(marked('ao d4 no controle de e5, e a coluna e semiaberta passa a ser nossa')).toEqual(['d4', 'e5', 'coluna e'])
    expect(marked('Este peão da coluna a está longe de tudo')).toEqual(['coluna a'])
  })

  // Known broken case: "e" and "a" are also words in Portuguese and Spanish.
  it('rejects "coluna e" followed by a word, where "e" may be the conjunction', () => {
    expect(findSquareMentions('A torre abre a coluna e domina o tabuleiro.')).toEqual([])
    expect(findSquareMentions('a coluna a ser aberta')).toEqual([])
    expect(findSquareMentions('A torre ganha a coluna e fica ativa.')).toEqual([])
  })

  it('leaves ranks out: "a 7ª fileira" depends on which side is speaking', () => {
    expect(findSquareMentions('A torre na 7ª fileira e na sétima fileira.')).toEqual([])
  })
})

describe('splitBySquares', () => {
  it('splits the text around each mention, keeping every character', () => {
    const text = 'O Cf3 vigia e5.'
    const segments = splitBySquares(text)
    expect(segments).toEqual([
      { kind: 'text', text: 'O ' },
      { kind: 'mention', text: 'Cf3', mention: 'square', squares: ['f3'] },
      { kind: 'text', text: ' vigia ' },
      { kind: 'mention', text: 'e5', mention: 'square', squares: ['e5'] },
      { kind: 'text', text: '.' },
    ])
    expect(segments.map((s) => s.text).join('')).toBe(text)
  })

  it('returns the text whole when nothing is cited', () => {
    expect(splitBySquares('O rei preto se mexe.')).toEqual([{ kind: 'text', text: 'O rei preto se mexe.' }])
  })
})

describe('commentHighlights', () => {
  it('marks each cited square once', () => {
    const map = commentHighlights({ mentions: [{ kind: 'square', squares: ['e4', 'd5', 'e4'] }] })
    expect([...map.entries()]).toEqual([
      ['e4', 'comment-mark'],
      ['d5', 'comment-mark'],
    ])
  })

  it('tints a cited file more lightly, and a cited square on it keeps its mark', () => {
    const map = commentHighlights({
      mentions: [
        { kind: 'file', squares: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8'] },
        { kind: 'square', squares: ['h7'] },
      ],
    })
    expect(map.get('h1')).toBe('comment-line')
    expect(map.get('h7')).toBe('comment-mark')
    expect(map.size).toBe(8)
  })

  it("respects the author's circles: a square already circled gets no second mark", () => {
    const map = commentHighlights({ mentions: [{ kind: 'square', squares: ['h7', 'd3'] }], circled: ['h7'] })
    expect(map.has('h7')).toBe(false)
    expect(map.get('d3')).toBe('comment-mark')
  })

  it('reinforces the square the student points at in the text, even a circled one', () => {
    const map = commentHighlights({ mentions: [{ kind: 'square', squares: ['h7', 'd3'] }], circled: ['h7'], focused: ['h7'] })
    expect(map.get('h7')).toBe('comment-focus')
    expect(map.get('d3')).toBe('comment-mark')
  })

  it('reinforces a whole file when its name is pointed at', () => {
    const squares = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']
    const map = commentHighlights({ mentions: [{ kind: 'file', squares }], focused: squares })
    expect(new Set(map.values())).toEqual(new Set(['comment-line comment-focus']))
  })

  it('has nothing to mark without mentions', () => {
    expect(commentHighlights({ mentions: [] }).size).toBe(0)
  })
})
