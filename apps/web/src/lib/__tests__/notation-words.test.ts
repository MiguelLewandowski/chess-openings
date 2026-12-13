import { describe, expect, it } from 'vitest'
import { branchToLanguage, lineToLanguage, sanToLanguage, sanToWords, toWords } from '@/lib/notation-words'

describe('toWords (pt)', () => {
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
    expect(toWords(input, 'pt')).toBe(expected)
  })

  it('rewrites moves inside a sentence, keeping the rest', () => {
    expect(toWords('A ameaça é 5.Cxf7, garfando a dama de d8.', 'pt')).toBe(
      'A ameaça é 5. cavalo toma em f7, garfando a dama de d8.',
    )
    expect(toWords('Depois de 7...Rxf7 ficamos com torre e dois peões.', 'pt')).toBe(
      'Depois de 7... rei toma em f7 ficamos com torre e dois peões.',
    )
    expect(toWords('Com 4...d6 chegamos à mesma posição de 3...d6 4.c3 Cc6: o peão reforça e5.', 'pt')).toBe(
      'Com 4... peão para d6 chegamos à mesma posição de 3... peão para d6 4. peão para c3 cavalo para c6: o peão reforça e5.',
    )
  })

  it("reads Black's pawn reply right after a numbered White move as a move", () => {
    expect(toWords('2...Cf6 3.d3 d5', 'pt')).toBe('2... cavalo para f6 3. peão para d3 peão para d5')
    expect(toWords('Depois de 1.e4 e5 2.Cf3 o jogo segue.', 'pt')).toBe(
      'Depois de 1. peão para e4 peão para e5 2. cavalo para f3 o jogo segue.',
    )
    // Only directly after the White move: a square later in the sentence is still a square.
    expect(toWords('Com 4.d4 o peão controla e5.', 'pt')).toBe('Com 4. peão para d4 o peão controla e5.')
  })

  it('reads the card titles, keeping the question mark of a trap', () => {
    expect(toWords('após 4...Bg4', 'pt')).toBe('após 4... bispo para g4')
    expect(toWords('3...Bxf2+?', 'pt')).toBe('3... bispo toma em f2, com xeque?')
    expect(toWords('3...Cf6?', 'pt')).toBe('3... cavalo para f6?')
  })

  it('capitalizes a move that opens the text or a sentence', () => {
    expect(toWords('Cf3 protege o peão.', 'pt')).toBe('Cavalo para f3 protege o peão.')
    expect(toWords('Fim da linha. O-O deixa o rei seguro.', 'pt')).toBe('Fim da linha. Roque pequeno deixa o rei seguro.')
    expect(toWords('Atenção! Bxf7+ ganha material.', 'pt')).toBe('Atenção! Bispo toma em f7, com xeque ganha material.')
  })

  it('reads a piece named by its square after an article, possessive or preposition', () => {
    expect(toWords('As pretas cravam o Cf3.', 'pt')).toBe('As pretas cravam o cavalo de f3.')
    expect(toWords('Abrimos a diagonal do Bc4.', 'pt')).toBe('Abrimos a diagonal do bispo de c4.')
    expect(toWords('Atacamos nosso Cf6 de novo.', 'pt')).toBe('Atacamos nosso cavalo de f6 de novo.')
    expect(toWords('A diagonal aberta pelo Bb5.', 'pt')).toBe('A diagonal aberta pelo bispo de b5.')
    expect(toWords('Defendemos com o Cd2.', 'pt')).toBe('Defendemos com o cavalo de d2.')
    expect(toWords('O cavalo atacaria a Df6.', 'pt')).toBe('O cavalo atacaria a dama de f6.')
    expect(toWords('O lance também protege o Bc5 e a Td1.', 'pt')).toBe('O lance também protege o bispo de c5 e a torre de d1.')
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
    for (const text of untouched) expect(toWords(text, 'pt')).toBe(text)
  })

  it('keeps a real lesson comment intact when its squares stand for pawns', () => {
    const golden = 'Atacamos o e4 na hora, com o d5 apoiado pelo peão de e6.'
    expect(toWords(golden, 'pt')).toBe(golden)
  })

  it('reads a full lesson comment from the catalog', () => {
    expect(
      toWords('O peão de d4 ataca o Bc5 e defende o nosso cavalo de e5, como em 5...d6 6.d4 Bxd4 7.Cxd4 exd4 8.e5.', 'pt'),
    ).toBe(
      'O peão de d4 ataca o bispo de c5 e defende o nosso cavalo de e5, como em 5... peão para d6 6. peão para d4 bispo toma em d4 7. cavalo toma em d4 peão de e toma em d4 8. peão para e5.',
    )
  })
})

describe('sanToLanguage (pt)', () => {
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
    expect(sanToLanguage(english, 'pt')).toBe(portuguese)
  })
})

describe('lineToLanguage (pt)', () => {
  it('translates every move of a numbered line in English SAN', () => {
    expect(lineToLanguage('1.c4 Nf6 2.g3 g6', 'pt')).toBe('1.c4 Cf6 2.g3 g6')
    expect(lineToLanguage('1.d4 Kg8 2.d5 Kh8', 'pt')).toBe('1.d4 Rg8 2.d5 Rh8')
    expect(lineToLanguage('1...Nf6 2.Qxd8+', 'pt')).toBe('1...Cf6 2.Dxd8+')
  })

  it('reads out in words once translated', () => {
    expect(toWords(lineToLanguage('1.e4 e5 2.Bc4 Bc5', 'pt'), 'pt')).toBe(
      '1. peão para e4 peão para e5 2. bispo para c4 bispo para c5',
    )
  })
})

describe('sanToWords (pt)', () => {
  it('reads a single move, pawn moves included, without capitalizing', () => {
    expect(sanToWords('e4', 'pt')).toBe('peão para e4')
    expect(sanToWords('Cf6', 'pt')).toBe('cavalo para f6')
    expect(sanToWords('O-O-O', 'pt')).toBe('roque grande')
  })

  it('returns anything that is not a move unchanged', () => {
    expect(sanToWords('Dama', 'pt')).toBe('Dama')
  })
})

describe('toWords (en)', () => {
  it.each([
    ['Nc5', 'Knight to c5'],
    ['4...Nf6', '4... knight to f6'],
    ['4.d4', '4. pawn to d4'],
    ['...c5', '... pawn to c5'],
    ['Nxe5', 'Knight takes on e5'],
    ['exd5', 'E-pawn takes on d5'],
    ['Bxd7+', 'Bishop takes on d7, check'],
    ['Qh4#', 'Queen to h4, checkmate'],
    ['O-O', 'Castles short'],
    ['O-O-O', 'Castles long'],
    ['e8=Q', 'Pawn to e8 and promotes to a queen'],
    ['exd8=N+', 'E-pawn takes on d8 and promotes to a knight, check'],
    ['Nbd7', 'Knight from the b-file to d7'],
    ['N1f3', 'Knight from the 1st rank to f3'],
    ['Ng1f3', 'Knight from g1 to f3'],
    ['Rae1', 'Rook from the a-file to e1'],
    ['Kxf7', 'King takes on f7'],
  ])('reads %s as "%s"', (input, expected) => {
    expect(toWords(input, 'en')).toBe(expected)
  })

  it('rewrites the moves of a real lesson comment', () => {
    expect(toWords('After 3.Nc3 Bb4 the pin is annoying.', 'en')).toBe(
      'After 3. knight to c3 bishop to b4 the pin is annoying.',
    )
    expect(toWords('Black plays ...c5 at once.', 'en')).toBe('Black plays ... pawn to c5 at once.')
    expect(toWords('After 1.e4 e5 2.Nf3 the game goes on.', 'en')).toBe(
      'After 1. pawn to e4 pawn to e5 2. knight to f3 the game goes on.',
    )
    expect(toWords('The threat is 5.Nxf7, forking the queen on d8.', 'en')).toBe(
      'The threat is 5. knight takes on f7, forking the queen on d8.',
    )
  })

  it('reads a piece named by its square after a determiner', () => {
    expect(toWords('Black pins the Nf3.', 'en')).toBe('Black pins the knight on f3.')
    expect(toWords("White's Bc4 eyes f7.", 'en')).toBe("White's bishop on c4 eyes f7.")
    expect(toWords('We attack their Nf6 again.', 'en')).toBe('We attack their knight on f6 again.')
    expect(toWords('This also guards our Bc5 and a Rd1.', 'en')).toBe(
      'This also guards our bishop on c5 and a rook on d1.',
    )
  })

  it('leaves squares, plain words, results and acronyms alone', () => {
    const untouched = [
      'Be careful: the pawn controls e4 and d5.',
      'Queen, King, Rook, Bishop and Knight are words.',
      'The game ended 1-0, the other 0-1.',
      'Read the PGN, the SAN and the FEN.',
      'It is the choice of 13% of players rated 1600 to 2000.',
      'The bishop goes to the a2–g8 diagonal.',
    ]
    for (const text of untouched) expect(toWords(text, 'en')).toBe(text)
  })

  it('does not read Portuguese letters as English pieces', () => {
    expect(toWords('Cf3', 'en')).toBe('Cf3')
    expect(toWords('Df3', 'en')).toBe('Df3')
  })
})

describe('toWords (es)', () => {
  it.each([
    ['Cc5', 'Caballo a c5'],
    ['4...Cf6', '4... caballo a f6'],
    ['4.d4', '4. peón a d4'],
    ['...c5', '... peón a c5'],
    ['Cxe5', 'Caballo toma en e5'],
    ['exd5', 'Peón de e toma en d5'],
    ['Axd7+', 'Alfil toma en d7, con jaque'],
    ['Dh4#', 'Dama a h4, jaque mate'],
    ['O-O', 'Enroque corto'],
    ['O-O-O', 'Enroque largo'],
    ['e8=D', 'Peón a e8 y corona dama'],
    ['exd8=C+', 'Peón de e toma en d8 y corona caballo, con jaque'],
    ['Cbd7', 'Caballo de la columna b a d7'],
    ['C1f3', 'Caballo de la fila 1 a f3'],
    ['Cg1f3', 'Caballo de g1 a f3'],
    ['Tae1', 'Torre de la columna a a e1'],
    ['Rxf7', 'Rey toma en f7'],
  ])('reads %s as "%s"', (input, expected) => {
    expect(toWords(input, 'es')).toBe(expected)
  })

  it('rewrites the moves of a real lesson comment', () => {
    expect(toWords('Tras 3.Cc3 Ab4 la clavada molesta.', 'es')).toBe(
      'Tras 3. caballo a c3 alfil a b4 la clavada molesta.',
    )
    expect(toWords('Las negras juegan ...c5 enseguida.', 'es')).toBe('Las negras juegan ... peón a c5 enseguida.')
    expect(toWords('Después de 1.e4 e5 2.Cf3 la partida sigue.', 'es')).toBe(
      'Después de 1. peón a e4 peón a e5 2. caballo a f3 la partida sigue.',
    )
  })

  it('reads a piece named by its square after a determiner', () => {
    expect(toWords('Las negras clavan el Cf3.', 'es')).toBe('Las negras clavan el caballo de f3.')
    expect(toWords('Abrimos la diagonal del Ac4.', 'es')).toBe('Abrimos la diagonal del alfil de c4.')
    expect(toWords('El caballo atacaría la Df6.', 'es')).toBe('El caballo atacaría la dama de f6.')
    expect(toWords('Atacamos nuestro Cf6 y su Td1.', 'es')).toBe('Atacamos nuestro caballo de f6 y su torre de d1.')
  })

  it('leaves squares, plain words, results and acronyms alone', () => {
    const untouched = [
      'Controla la casilla d5.',
      'El peón controla e4 y d5.',
      'Dama, Alfil, Caballo, Torre, Rey y Cuidado son palabras.',
      'La partida terminó 1-0, y la otra 0-1.',
      'Mira el PGN, el SAN y el FEN.',
      'El alfil va a la diagonal a2–g8.',
    ]
    for (const text of untouched) expect(toWords(text, 'es')).toBe(text)
  })

  it('does not read the Portuguese bishop as a Spanish piece', () => {
    expect(toWords('Bc4', 'es')).toBe('Bc4')
  })
})

describe('sanToLanguage', () => {
  it.each([
    ['Nf3', 'Nf3'],
    ['Qh5', 'Qh5'],
    ['e8=Q#', 'e8=Q#'],
    ['O-O', 'O-O'],
  ])('keeps English SAN as it is in English: %s', (san, expected) => {
    expect(sanToLanguage(san, 'en')).toBe(expected)
  })

  it.each([
    ['Nf3', 'Cf3'],
    ['Bxf7+', 'Axf7+'],
    ['Qh5', 'Dh5'],
    ['Rae1', 'Tae1'],
    ['Kxf7', 'Rxf7'],
    ['e8=Q#', 'e8=D#'],
    ['exd8=B', 'exd8=A'],
    ['O-O-O', 'O-O-O'],
    ['e4', 'e4'],
  ])('translates %s to Spanish %s', (san, expected) => {
    expect(sanToLanguage(san, 'es')).toBe(expected)
  })
})

describe('lineToLanguage', () => {
  it('keeps the line in English and translates it to Spanish', () => {
    expect(lineToLanguage('1.c4 Nf6 2.g3 Bg7', 'en')).toBe('1.c4 Nf6 2.g3 Bg7')
    expect(lineToLanguage('1.c4 Nf6 2.g3 Bg7', 'es')).toBe('1.c4 Cf6 2.g3 Ag7')
    expect(lineToLanguage('1...Nf6 2.Qxd8+', 'es')).toBe('1...Cf6 2.Dxd8+')
  })

  it('reads out in words in each language', () => {
    expect(toWords(lineToLanguage('1.e4 e5 2.Bc4 Bc5', 'en'), 'en')).toBe(
      '1. pawn to e4 pawn to e5 2. bishop to c4 bishop to c5',
    )
    expect(toWords(lineToLanguage('1.e4 e5 2.Bc4 Bc5', 'es'), 'es')).toBe(
      '1. peón a e4 peón a e5 2. alfil a c4 alfil a c5',
    )
  })
})

describe('sanToWords (en, es)', () => {
  it('reads a single move without capitalizing', () => {
    expect(sanToWords('e4', 'en')).toBe('pawn to e4')
    expect(sanToWords('Nf6', 'en')).toBe('knight to f6')
    expect(sanToWords('O-O-O', 'en')).toBe('castles long')
    expect(sanToWords('e4', 'es')).toBe('peón a e4')
    expect(sanToWords('Af6', 'es')).toBe('alfil a f6')
    expect(sanToWords('O-O', 'es')).toBe('enroque corto')
  })

  it('returns anything that is not a move in that language unchanged', () => {
    expect(sanToWords('Queen', 'en')).toBe('Queen')
    expect(sanToWords('Cf3', 'en')).toBe('Cf3')
    expect(sanToWords('Bc4', 'es')).toBe('Bc4')
  })
})

// The importer labels every branch in Portuguese notation ("4...Cc6"), whatever the course
// language: an English course showed "Against 4...Cc6" next to "4...Nc6 5.c3".
describe('branchToLanguage', () => {
  it('writes the branch label in the letters of the course', () => {
    expect(branchToLanguage('4...Cc6', 'en')).toBe('4...Nc6')
    expect(branchToLanguage('6...Bg4', 'en')).toBe('6...Bg4')
    expect(branchToLanguage('6...Bg4', 'es')).toBe('6...Ag4')
    expect(branchToLanguage('2.Re2', 'en')).toBe('2.Ke2')
    expect(branchToLanguage('2.Tb1', 'es')).toBe('2.Tb1')
    expect(branchToLanguage('2.Dh5', 'en')).toBe('2.Qh5')
    expect(branchToLanguage('2.a8=D+', 'en')).toBe('2.a8=Q+')
  })

  it('leaves a Portuguese course and pawn moves as they are', () => {
    expect(branchToLanguage('4...Cc6', 'pt')).toBe('4...Cc6')
    expect(branchToLanguage('2.d4', 'en')).toBe('2.d4')
    expect(branchToLanguage('2.O-O', 'es')).toBe('2.O-O')
  })
})
