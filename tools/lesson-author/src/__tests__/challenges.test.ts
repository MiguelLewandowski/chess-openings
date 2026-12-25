import { describe, expect, it } from 'vitest'
import { checkChallenge, gatherEvidence, type Evidence } from '../challenges/check'
import { checkLessons } from '../challenges/lessons'
import { readChallenges } from '../challenges/read'
import type { Engine, EngineLine } from '../sources/engine'

const CORRIDOR = '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w - - 0 1'
const WINDOW = '6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1'
// The knight on c6 is defended by the pawn; the bishop on g4 is free.
const FREE_BISHOP = '6k1/1p3ppp/2n5/8/6b1/8/5PPP/2R2QK1 w - - 0 1'

function check(challenge: object, evidence?: Evidence) {
  const [entry] = readChallenges([{ id: 'x', licao: 'Mates', ordem: 1, fen: CORRIDOR, vez: 'brancas', tipo: 'move', pede: 'Dê o mate.', ...challenge }])
  const report = checkChallenge(entry, evidence)
  const of = (level: string) => report.findings.filter((f) => f.level === level).map((f) => f.text)
  return { errors: of('error'), looks: of('look'), unread: report.unread }
}

const line = (san: string, cp: number): EngineLine => ({ san: san.split(' '), cp, mate: null })
const evidence = (...lines: EngineLine[]): Evidence => ({ lines, solved: null })

describe('the answer of a move challenge', () => {
  it('passes when the list has every mate', () => {
    expect(check({ aceita: ['Ra8#', 'Rd8#'] }).errors).toEqual([])
    expect(check({ aceita: 'mate' }).errors).toEqual([])
  })

  it('finds the mate that was left out', () => {
    expect(check({ aceita: ['Ra8#'] }).errors).toEqual(['ficou de fora Td8#, que também faz o que o pedido diz ("mate")'])
  })

  it('refuses an accepted move that does not do what was asked', () => {
    expect(check({ aceita: ['Ra8#', 'Rd8#', 'Rd7'] }).errors).toEqual(['aceita Td7, que não faz o que o pedido diz ("mate")'])
  })

  it('reads the moves in Portuguese or in English, and says what is not a legal move', () => {
    expect(check({ aceita: ['Td8#', 'Ta8'] }).errors).toEqual([])
    expect(check({ aceita: ['Td8#', 'Ta8', 'Rd8'] }).errors).toEqual(['"Rd8", em "aceita", não é um lance possível (o arquivo está com as letras do português)'])
  })

  it('asks a person when R may be the king or the rook', () => {
    const both = { fen: '6k1/8/8/8/8/8/8/R5K1 w - - 0 1', pede: 'Avance.' }
    expect(check({ ...both, aceita: ['Rf1'] }).looks).toContain('"Rf1", em "aceita", foi lido como Tf1, mas também pode ser Rf1')
    expect(check({ ...both, aceita: ['Rf1', 'Ta2'] }).looks.join()).not.toContain('foi lido')
  })

  it('refuses an accepted move the engine punishes', () => {
    const capture = { fen: '3r2k1/r4ppp/8/8/8/8/5PPP/Q2R2K1 w - - 0 1', pede: 'Capture uma torre.', aceita: ['Rxd8#', 'Qxa7'] }
    expect(check(capture, evidence(line('Rxd8#', 9990), line('Qxa7 Rxd1#', -9990))).errors).toEqual(['aceita Dxa7, mas leva mate: 1.Dxa7 Txd1#'])
  })

  it('reads which piece takes and which is taken', () => {
    const two = '6k1/5ppp/2n1b3/8/2B5/8/5PPP/2R2K2 w - - 0 1'
    expect(check({ fen: two, pede: 'Capture o bispo.', aceita: ['Bxe6'] }, evidence(line('Bxe6', 300), line('Rc3', 0))).errors).toEqual([])
    expect(check({ fen: two, pede: 'Capture o bispo.', aceita: ['Bxe6', 'Bd5'] }, evidence(line('Bxe6', 300))).errors).toEqual(['aceita Bd5, que não faz o que o pedido diz ("capture de bispo")'])
    expect(check({ pede: 'Dê o mate com a dama.', aceita: ['Rd8#'] }).errors).toEqual(['aceita Td8#, que não faz o que o pedido diz ("mate com dama")'])
  })

  it('weighs the material once the exchange is over', () => {
    const trade = { fen: FREE_BISHOP, pede: 'Capture uma peça.', aceita: ['Rxc6'] }
    const { errors } = check(trade, evidence(line('Qc4 Be6', 200), line('Rxc6 bxc6 Qc4', 0)))
    expect(errors).toEqual(['aceita Txc6, mas perde material: 1.Txc6 bxc6 2.Dc4'])
  })

  it('uses the tablebase for the result', () => {
    const fen = '8/8/8/4k3/8/4K3/4P3/8 w - - 0 1'
    const solved = {
      outcome: 'win' as const,
      distance: 20,
      moves: [
        { san: 'Kd3', uci: 'e3d3', outcome: 'win' as const, distance: 20, mate: 40 },
        { san: 'Kf3', uci: 'e3f3', outcome: 'draw' as const, distance: null, mate: null },
      ],
    }
    expect(check({ fen, pede: 'Leve o rei para o lado do peão.', aceita: ['Kd3', 'Kf3'] }, { lines: [line('Kd3', 100), line('Kf3', 0)], solved }).errors).toEqual(['aceita Rf3, mas a posição era vitória e vira empate'])
  })

  it('only asks a person to look when the request is not a rule', () => {
    const found = check({ pede: 'Ataque o peão de f7.', aceita: ['Rd7'] }, evidence(line('Rd7', 500), line('Ra7', 500), line('h3', 500)))
    expect(found.errors).toEqual([])
    expect(found.looks).toEqual(['o programa não entendeu o pedido como regra, e estes lances são tão bons quanto os aceitos: h3, Ta7'])
  })
})

describe('a right answer that is a bad move, a mistake that is a good one', () => {
  // The scholar's mate: the queen and the bishop aim at f7.
  const defend = { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 1', vez: 'pretas', pede: 'Impeça o mate.' }

  it('refuses the accepted move that stays far behind the best one', () => {
    const lines = evidence(line('g6', 20), line('Qe7', 60), line('d5 Bxd5', 330))
    expect(check({ ...defend, aceita: ['g6', 'Qe7', 'd5'] }, lines).errors).toEqual(['aceita d5, mas fica 3,1 abaixo do melhor (g6): 1...d5 2.Bxd5'])
    const near = check({ ...defend, aceita: ['g6', 'Qe7'] }, evidence(line('g6', 20), line('Qe7', 190)))
    expect(near.errors).toEqual([])
    expect(near.looks.join()).toContain('aceita De7, mas fica 1,7 abaixo do melhor')
  })

  it('only asks a person when the accepted move still wins', () => {
    const lines = evidence(line('Qa8', 900), line('Qb7 h6', 600))
    const found = check({ fen: '6k1/5ppp/8/8/8/8/1Q6/6K1 w - - 0 1', pede: 'Avance a dama.', aceita: ['Qa3', 'Qb7'] }, lines)
    expect(found.errors).toEqual([])
    expect(found.looks.join()).toContain('aceita Db7: ganha, mas fica longe do melhor (Da8)')
  })

  it('refuses a defence that gives the piece away in a lost game, and one that is mated anyway', () => {
    const lost = { fen: '3r3k/ppp2p1p/5p2/7P/P6r/5R2/5PP1/6K1 w - - 0 1', pede: 'Impeça o mate.' }
    expect(check({ ...lost, aceita: ['g3', 'Rd3'] }, evidence(line('g3', -790), line('Rd3 Rxd3', -900))).errors).toEqual(['aceita Td3, mas entrega a peça: 1.Td3 Txd3'])
    const mated: EngineLine = { san: ['g3', 'Rd1+'], cp: null, mate: -5 }
    expect(check({ ...lost, aceita: ['g3'] }, evidence(mated)).errors).toEqual(['aceita g3, mas leva mate em 5, e nenhum lance evita: 1.g3 Td1+'])
  })

  it('refuses to call a mistake what is as good, or mates', () => {
    const capture = { fen: '6k1/5ppp/8/8/4r3/8/8/1Q4K1 w - - 0 1', pede: 'Capture a torre com a dama.', aceita: ['Qxe4'] }
    const mates = evidence(line('Qxe4', 900), { san: ['Qb8+', 'Re8', 'Qxe8#'], cp: null, mate: 2 })
    expect(check({ ...capture, erros: { 'Qb8+': 'A torre entra na frente.' } }, mates).errors).toEqual(['Db8+ está em "erros", mas dá mate em 2'])
    expect(check({ ...capture, erros: { 'Qb8+': 'Também ganha, mas demora mais.' } }, mates).errors).toEqual([])
    expect(check({ ...capture, erros: { 'Qb8+': 'That wins too, but it takes a move longer.' } }, mates).errors).toEqual([])
    // Not what was asked, and no mate: the request says enough.
    expect(check({ ...capture, erros: { Qb7: 'A dama não capturou nada.' } }, evidence(line('Qxe4', 900), line('Qb7', 900))).errors).toEqual([])
    const good = check({ ...defend, aceita: ['g6'], erros: { Qe7: 'Atrapalha o bispo.' } }, evidence(line('g6', 20), line('Qe7', 40)))
    expect(good.errors).toEqual(['De7 está em "erros", mas é tão bom quanto o que é aceito'])
    const admitted = check({ ...defend, aceita: ['g6'], erros: { Qe7: 'That works in a real game too, but it blocks the bishop.' } }, evidence(line('g6', 20), line('Qe7', 40)))
    expect(admitted.errors).toEqual([])
    const lost = { fen: '3r3k/ppp2p1p/5p2/7P/P6r/5R2/5PP1/6K1 w - - 0 1', pede: 'Impeça o mate.', aceita: ['g3'], erros: { Rd3: 'A torre dele captura a sua.' } }
    expect(check(lost, evidence(line('g3', -790), line('Rd3 Rxd3', -800))).errors).toEqual([])
  })

  it('asks for the word when a mistake mates later than the answer', () => {
    const slow = { ...evidence(line('Ra8#', 9990), { san: ['Rd7'], cp: null, mate: 3 }) }
    expect(check({ aceita: 'mate', erros: { Rd7: 'A torre não ataca o rei.' } }, slow)).toMatchObject({ errors: [], looks: ['Td7 está em "erros", mas dá mate em 3: a frase precisa dizer que também ganha, só que demora mais'] })
  })

  it('counts the mate of a reply from before the move', async () => {
    const engine: Engine = {
      name: 'fake',
      analyse: async (fen) => ({ source: 'fake', depth: 12, lines: [fen === CORRIDOR ? { san: ['Ra8#'], cp: null, mate: 1 } : { san: ['h6', 'Ra8#'], cp: null, mate: 1 }] }),
      close: async () => {},
    }
    const [entry] = readChallenges([{ fen: CORRIDOR, tipo: 'move', pede: 'Dê o mate.', aceita: 'mate', erros: { Rd7: 'Não ataca o rei.' } }])
    const found = await gatherEvidence([entry], engine, null)
    expect(found.get(entry)?.lines?.at(-1)).toEqual({ san: ['Rd7', 'h6', 'Ra8#'], cp: null, mate: 2 })
  })
})

describe('the lessons', () => {
  const lesson = (name: string, challenges: object[], more: { texts?: string[]; teachesSquares?: boolean } = {}) => ({ name, challenges: readChallenges(challenges), ...more })
  const looks = (...lessons: ReturnType<typeof lesson>[]) => checkLessons(lessons).map((f) => f.text)
  const quiet = { tipo: 'squares', fen: '7k/8/8/8/8/8/8/R5K1 b - - 0 1', pede: 'Para onde o rei pode ir?', aceita: 'king-flights' }

  it('counts the mates that are the only check', () => {
    const only = { tipo: 'move', fen: CORRIDOR, pede: 'Dê o mate.', aceita: 'mate' }
    const chosen = { ...only, fen: '6k1/5ppp/8/8/2B5/8/5PPP/R5K1 w - - 0 1' }
    expect(looks(lesson('A', [only, chosen]))).toEqual(['A: em 1 de 2 mates pedidos, o mate é o único xeque'])
  })

  it('counts the verdicts in a row with the same answer', () => {
    const verdict = (rook: string) => ({ tipo: 'verdict', fen: `6k1/5pp1/7p/8/8/8/${rook}/3R2K1 w - - 0 1`, pede: 'É mate?', lance: 'Rd8+' })
    expect(looks(lesson('A', [verdict('5PPP'), quiet, verdict('P4PPP'), verdict('1P3PPP')]))).toEqual(['A: 3 vereditos seguidos têm a mesma resposta'])
    expect(looks(lesson('A', [verdict('5PPP'), verdict('P4PPP')]))).toEqual([])
  })

  it('counts the sentences that name a square before the lesson that teaches them', () => {
    const named = { ...quiet, acerto: 'O rei foi para g7.' }
    const other = { ...quiet, fen: '7k/8/8/8/8/8/8/1R4K1 b - - 0 1', acerto: 'Jogue Td8.' }
    expect(looks(lesson('A', [named], { texts: ['A torre em a1.'] }), lesson('B', [other], { teachesSquares: true }))).toEqual(['A: 2 frases dizem nome de casa, e nenhuma lição até aqui ensinou'])
  })

  it('finds the position asked twice', () => {
    expect(looks(lesson('A', [quiet]), lesson('B', [{ ...quiet, id: 'b1' }]))).toEqual(['desafio 1 (b1) repete a posição de desafio 1'])
  })
})

describe('the position and the sentences', () => {
  it('stops at an impossible position and at the wrong turn', () => {
    expect(check({ fen: '8/8/8/8/8/8/5PPP/R2R2K1 w - - 0 1' }).errors[0]).toContain('posição impossível')
    expect(check({ fen: '3R2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1' }).errors).toEqual(['posição impossível: o rei de quem não joga está em xeque'])
    expect(check({ vez: 'pretas', aceita: 'mate' }).errors).toEqual(['"vez" diz pretas, mas na posição quem joga são as brancas'])
  })

  it('counts the words', () => {
    expect(check({ aceita: 'mate', acerto: 'palavra '.repeat(26) }).errors).toEqual(['"acerto" tem 26 palavras (o limite é 25)'])
  })

  it('checks the reason of a known mistake', () => {
    const wrong = (text: string) => check({ fen: WINDOW, pede: 'Ataque o peão de f7.', aceita: ['Rd7'], erros: { 'Rd8+': text } }).errors
    expect(wrong('É xeque, mas o rei foge para h7.')).toEqual([])
    expect(wrong('O rei foge para f8.')).toEqual(['erro Td8+: "O rei foge para f8.": o rei não pode ir para f8'])
    expect(wrong('Não é xeque.')).toEqual(['erro Td8+: "Não é xeque.": o rei está em xeque'])
    expect(wrong('É mate, e a torre captura.')).toHaveLength(2)
    expect(wrong('O bispo entra na frente.')).toEqual(['erro Td8+: "O bispo entra na frente.": bispo não tem como entrar na frente do xeque'])
  })

  it('checks who takes back', () => {
    const wrong = (text: string) => check({ fen: FREE_BISHOP, pede: 'Capture a peça de graça.', aceita: ['Rxc6'], erros: { Rxc6: text } }).errors
    expect(wrong('O cavalo está defendido: o peão toma a torre.').join()).not.toContain('"O cavalo')
    expect(wrong('A dama captura a torre.').join()).toContain('nenhum lance de dama faz a captura que a frase diz')
  })

  it('reads "de volta" as the square of the capture, not the whole board', () => {
    const [bishop] = readChallenges([{ fen: '6k1/1p3ppp/8/8/6b1/r4P2/P5PP/6K1 w - - 0 1', tipo: 'move', pede: 'Capture o bispo.', aceita: ['fxg4'], acerto: 'Ninguém captura de volta.' }])
    expect(checkChallenge(bishop, evidence(line('fxg4', 300))).findings).toEqual([])
  })

  it('checks pieces, lines and moves', () => {
    const right = (acerto: string) => check({ aceita: ['Ra8#', 'Rd8#'], acerto })
    expect(right('A torre de a1 foi até o fim, e o rei em g8 não tem casa.').errors).toEqual([])
    expect(right('A torre de b1 deu o mate.').errors).toHaveLength(2)
    expect(right('A coluna b está vazia.').looks).toHaveLength(2)
    expect(right('Depois de Tb8 acabou.').errors).toHaveLength(2)
    expect(check({ pede: 'Leve a torre até a fileira 7.', aceita: ['Rd7', 'Ra8'] }).errors).toEqual(['pedido: "Leve a torre até a fileira 7.": o pedido leva à fileira 7, mas a resposta vai para a8'])
  })

  it('counts the sentences it cannot judge', () => {
    expect(check({ aceita: 'mate', acerto: 'Muito bem jogado.' }).unread).toContain('acerto (depois de Ta8#): Muito bem jogado.')
  })
})

describe('the other kinds', () => {
  it('works out the squares again', () => {
    const squares = { fen: '7k/8/8/8/8/8/8/R5K1 b - - 0 1', vez: 'pretas', tipo: 'squares', pede: 'Para onde o rei pode ir?' }
    expect(check({ ...squares, aceita: 'king-flights' }).errors).toEqual([])
    expect(check({ ...squares, aceita: ['g7', 'h7', 'f8'] }).errors).toEqual(['ficou de fora g8 (as casas para onde rei pode ir)', 'aceita f8, que não entra em as casas para onde rei pode ir'])
  })

  it('knows that a pawn goes to one square and attacks others', () => {
    const pawn = { fen: '6k1/8/8/8/8/4P3/8/6K1 w - - 0 1', tipo: 'squares', aceita: 'attacked-by:e3' }
    expect(check({ ...pawn, pede: 'Que casas o peão ataca?' }).errors).toEqual([])
    expect(check({ ...pawn, pede: 'Para onde o peão pode ir?' }).errors).toHaveLength(2)
  })

  it('reads the verdict off the board', () => {
    const verdict = { fen: WINDOW, tipo: 'verdict', pede: 'É mate ou não é?', lance: 'Rd8+' }
    expect(check({ ...verdict, resposta: 'É só xeque', acerto: 'O rei foge para h7.' }).errors).toEqual([])
    expect(check({ ...verdict, resposta: 'É mate' }).errors).toEqual(['a resposta escrita é "É mate", mas a posição é só xeque'])
    expect(check({ ...verdict, lance: null }).errors).toEqual(['pergunta se é mate, mas a posição não tem xeque nem afogamento'])
  })

  it('checks that a game can reach its goal', () => {
    const play = { fen: '7k/8/8/8/8/8/P7/4K3 w - - 0 1', tipo: 'play', pede: 'Leve o peão até o fim em 4 lances.', meta: 'promote', limite: 4 }
    expect(check(play).errors).toEqual(['o peão precisa de 5 lances, e o limite é 4'])
    expect(check({ ...play, meta: 'mate', limite: 6 }).errors).toEqual(['o pedido diz 4 lances, e o limite é 6'])
  }, 30_000)

  it('refuses a game against a defence that is over in one move', () => {
    const play = { fen: '4k3/7R/8/8/8/8/8/R3K3 w - - 0 1', tipo: 'play', pede: 'Dê o mate em 5 lances.', meta: 'mate', limite: 5, rival: 'defends' }
    expect(check(play).errors).toEqual(['a partida contra quem se defende acaba em um lance: Ta8#'])
    expect(check({ ...play, rival: 'random' }).errors).toEqual([])
    const pawn = { ...play, fen: '7k/P7/8/8/8/8/8/4K3 w - - 0 1', pede: 'Promova o peão.', meta: 'promote' }
    expect(check(pawn).errors.join()).toContain('acaba em um lance: a8=D+')
  }, 30_000)

  it('reads what is said at the end of a game at its end', () => {
    const play = { fen: '8/8/4k3/R7/1R6/8/8/6K1 w - - 0 1', tipo: 'play', pede: 'Dê o mate.', meta: 'mate', limite: 12, rival: 'defends' }
    expect(check({ ...play, acerto: 'Isso é xeque-mate. O rei não tem casa.' }).errors).toEqual([])
    expect(check({ ...play, acerto: 'Isso não é xeque-mate.' }).errors).toEqual(['acerto: "Isso não é xeque-mate.": é mate'])
    expect(check({ ...play, fen: '7k/8/8/8/8/8/P7/4K3 w - - 0 1', meta: 'promote', acerto: 'Agora o rei está em xeque.' }).errors).toEqual([])
  }, 30_000)

  it('follows the arrow, which has to get there when it is the lesson', () => {
    const play = { fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', tipo: 'play', pede: 'Siga a seta.', meta: 'mate', limite: 5, rival: 'defends' }
    expect(check(play)).toMatchObject({ errors: [], looks: [expect.stringContaining('a seta não leva à meta em 5 lances'), expect.anything()] })
    expect(check({ ...play, guiado: true }).errors).toEqual(['a seta não leva à meta em 5 lances: falhou em 3 de 3 partidas'])
    expect(check({ ...play, fen: '8/8/4k3/R7/1R6/8/8/6K1 w - - 0 1', guiado: true }).errors).toEqual([])
    expect(check({ aceita: 'mate', guiado: true }).errors).toEqual(['"guiado" só vale para "play"'])
  }, 30_000)
})

describe('the file', () => {
  it('reads the names the app keeps', () => {
    const [entry] = readChallenges({ desafios: [{ kind: 'move', fen: CORRIDOR, side: 'WHITE', ask: 'Dê o mate.', rule: 'mate', accept: ['Ra8#'], misses: {}, after: null, marks: null }] })
    expect(entry.unknown).toEqual([])
    expect(checkChallenge(entry).findings.map((f) => f.text)).toEqual(['ficou de fora Td8#, que também faz o que o pedido diz ("mate")'])
  })

  it('reads the answer as a text or as a list', () => {
    expect(check({ aceita: 'Ra8#, Rd8#' }).errors).toEqual([])
    expect(check({ pede: 'Leve a torre até d7.', aceita: 'to:d7, d6' }, evidence(line('Rd7', 500))).errors).toEqual([])
  })

  it('names the challenge that cannot be read', () => {
    expect(() => readChallenges([{ id: 'a7', tipo: 'lance', fen: CORRIDOR, pede: 'x' }])).toThrow('desafio 1 (a7): tipo')
  })

  it('does not bother the engine with a mate', async () => {
    const asked: string[] = []
    const engine: Engine = { name: 'fake', analyse: async (fen) => (asked.push(fen), null), close: async () => {} }
    await gatherEvidence(readChallenges([{ fen: CORRIDOR, tipo: 'move', pede: 'Dê o mate.', aceita: 'mate' }, { fen: FREE_BISHOP, tipo: 'move', pede: 'Capture uma peça.', aceita: 'capture' }]), engine, null)
    expect(asked[0]).toBe(FREE_BISHOP)
    expect(asked).not.toContain(CORRIDOR)
  })

  it('does not ask the tablebase what the engine already settled', async () => {
    const probed: string[] = []
    const tablebase = { name: 'fake', probe: async (fen: string) => (probed.push(fen), null) }
    const engine = (mate: number | null): Engine => ({ name: 'fake', analyse: async () => ({ source: 'fake', depth: 12, lines: [{ san: ['Qb5+'], cp: mate ? null : 40, mate }] }), close: async () => {} })
    const play = readChallenges([{ fen: '8/8/8/3k4/8/8/1Q6/4K3 w - - 0 1', tipo: 'play', pede: 'Dê o mate.', meta: 'mate', limite: 12 }])
    await gatherEvidence(play, engine(9), tablebase)
    expect(probed).toEqual([])
    await gatherEvidence(play, engine(null), tablebase)
    expect(probed).toHaveLength(1)
  })
})
