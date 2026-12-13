import { describe, expect, it } from 'vitest'
import { lineToPortuguese, sanToPortuguese, sanToWords, toWords } from '@/lib/notation-words'

describe('toWords', () => {
  it.each([
    ['Cc5', 'Cavalo para c5'],
    ['4...Cf6', '4... cavalo para f6'],
    ['4.d4', '4. peão para d4'],
    ['4. d4', '4. peão para d4'],
    ['...c5', '... peão para c5'],
    ['Cxe5', 'Cavalo toma em e5'],
    ['exd5', 'Peão de e toma em d5'],
    ['Bxd7+', 'Bispo toma em d7, com xeque'],
    ['Dh4#', 'Dama para h4, xeque-mate'],
    ['O-O', 'Roque pequeno'],
    ['O-O-O', 'Roque grande'],
    ['e8=D', 'Peão para e8 e vira dama'],
    ['exd8=D+', 'Peão de e toma em d8 e vira dama, com xeque'],
    ['Cbd7', 'Cavalo de b para d7'],
    ['Cgf3', 'Cavalo de g para f3'],
    ['C1f3', 'Cavalo da fileira 1 para f3'],
    ['Tae1', 'Torre de a para e1'],
    ['Rxf7', 'Rei toma em f7'],
  ])('reads %s as "%s"', (input, expected) => {
    expect(toWords(input)).toBe(expected)
  })

  it('rewrites moves inside a sentence, keeping the rest', () => {
    expect(toWords('A ameaça é 5.Cxf7, garfando a dama de d8.')).toBe(
      'A ameaça é 5. cavalo toma em f7, garfando a dama de d8.',
    )
    expect(toWords('Depois de 7...Rxf7 ficamos com torre e dois peões.')).toBe(
      'Depois de 7... rei toma em f7 ficamos com torre e dois peões.',
    )
    expect(toWords('Com 4...d6 chegamos à mesma posição de 3...d6 4.c3 Cc6: o peão reforça e5.')).toBe(
      'Com 4... peão para d6 chegamos à mesma posição de 3... peão para d6 4. peão para c3 cavalo para c6: o peão reforça e5.',
    )
  })

  it("reads Black's pawn reply right after a numbered White move as a move", () => {
    expect(toWords('2...Cf6 3.d3 d5')).toBe('2... cavalo para f6 3. peão para d3 peão para d5')
    expect(toWords('Depois de 1.e4 e5 2.Cf3 o jogo segue.')).toBe(
      'Depois de 1. peão para e4 peão para e5 2. cavalo para f3 o jogo segue.',
    )
    // Only directly after the White move: a square later in the sentence is still a square.
    expect(toWords('Com 4.d4 o peão controla e5.')).toBe('Com 4. peão para d4 o peão controla e5.')
  })

  it('reads the card titles, keeping the question mark of a trap', () => {
    expect(toWords('após 4...Bg4')).toBe('após 4... bispo para g4')
    expect(toWords('3...Bxf2+?')).toBe('3... bispo toma em f2, com xeque?')
    expect(toWords('3...Cf6?')).toBe('3... cavalo para f6?')
  })

  it('capitalizes a move that opens the text or a sentence', () => {
    expect(toWords('Cf3 protege o peão.')).toBe('Cavalo para f3 protege o peão.')
    expect(toWords('Fim da linha. O-O deixa o rei seguro.')).toBe('Fim da linha. Roque pequeno deixa o rei seguro.')
    expect(toWords('Atenção! Bxf7+ ganha material.')).toBe('Atenção! Bispo toma em f7, com xeque ganha material.')
  })

  it('reads a piece named by its square after an article, possessive or preposition', () => {
    expect(toWords('As pretas cravam o Cf3.')).toBe('As pretas cravam o cavalo de f3.')
    expect(toWords('Abrimos a diagonal do Bc4.')).toBe('Abrimos a diagonal do bispo de c4.')
    expect(toWords('Atacamos nosso Cf6 de novo.')).toBe('Atacamos nosso cavalo de f6 de novo.')
    expect(toWords('A diagonal aberta pelo Bb5.')).toBe('A diagonal aberta pelo bispo de b5.')
    expect(toWords('Defendemos com o Cd2.')).toBe('Defendemos com o cavalo de d2.')
    expect(toWords('O cavalo atacaria a Df6.')).toBe('O cavalo atacaria a dama de f6.')
    expect(toWords('O lance também protege o Bc5 e a Td1.')).toBe('O lance também protege o bispo de c5 e a torre de d1.')
  })

  it('leaves squares, plain words, results and acronyms alone', () => {
    const untouched = [
      'Controla a casa d5.',
      'O peão controla e4 e d5.',
      'Dama, Bom, Casa, Cuidado, Torre, Bispo e Rei são palavras.',
      'O jogo terminou 1-0, e o outro 0-1.',
      'Veja o PGN, o SAN e o FEN da posição.',
      'Prepara o avanço d4 e o plano com b5.',
      'É a escolha de 13% dos amadores de 1600 a 2000.',
      'O bispo vai para a diagonal a2–g8.',
    ]
    for (const text of untouched) expect(toWords(text)).toBe(text)
  })

  it('keeps a real lesson comment intact when its squares stand for pawns', () => {
    const golden = 'Atacamos o e4 na hora, com o d5 apoiado pelo peão de e6.'
    expect(toWords(golden)).toBe(golden)
  })

  it('reads a full lesson comment from the catalog', () => {
    expect(
      toWords('O peão de d4 ataca o Bc5 e defende o nosso cavalo de e5, como em 5...d6 6.d4 Bxd4 7.Cxd4 exd4 8.e5.'),
    ).toBe(
      'O peão de d4 ataca o bispo de c5 e defende o nosso cavalo de e5, como em 5... peão para d6 6. peão para d4 bispo toma em d4 7. cavalo toma em d4 peão de e toma em d4 8. peão para e5.',
    )
  })
})

describe('sanToPortuguese', () => {
  it.each([
    ['Nf3', 'Cf3'],
    ['Bxf7+', 'Bxf7+'],
    ['Qh5', 'Dh5'],
    ['Rae1', 'Tae1'],
    ['Kxf7', 'Rxf7'],
    ['e8=Q#', 'e8=D#'],
    ['exd8=N', 'exd8=C'],
    ['O-O', 'O-O'],
    ['e4', 'e4'],
  ])('translates %s to %s', (english, portuguese) => {
    expect(sanToPortuguese(english)).toBe(portuguese)
  })
})

describe('lineToPortuguese', () => {
  it('translates every move of a numbered line in English SAN', () => {
    expect(lineToPortuguese('1.c4 Nf6 2.g3 g6')).toBe('1.c4 Cf6 2.g3 g6')
    expect(lineToPortuguese('1.d4 Kg8 2.d5 Kh8')).toBe('1.d4 Rg8 2.d5 Rh8')
    expect(lineToPortuguese('1...Nf6 2.Qxd8+')).toBe('1...Cf6 2.Dxd8+')
  })

  it('reads out in words once translated', () => {
    expect(toWords(lineToPortuguese('1.e4 e5 2.Bc4 Bc5'))).toBe(
      '1. peão para e4 peão para e5 2. bispo para c4 bispo para c5',
    )
  })
})

describe('sanToWords', () => {
  it('reads a single move, pawn moves included, without capitalizing', () => {
    expect(sanToWords('e4')).toBe('peão para e4')
    expect(sanToWords('Cf6')).toBe('cavalo para f6')
    expect(sanToWords('O-O-O')).toBe('roque grande')
  })

  it('returns anything that is not a move unchanged', () => {
    expect(sanToWords('Dama')).toBe('Dama')
  })
})
