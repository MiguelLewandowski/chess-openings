import { positionKey, withTurn } from '@chess-openings/domain'
import { describe, expect, it } from 'vitest'
import { auditCourse, type AuditDeps } from '../audit'
import { readCourse } from '../course'
import { playLine } from '../pgn/lines'
import { illegalQuotes } from '../quoted'
import type { Engine, EngineLine } from '../sources/engine'
import type { ExplorerResult } from '../sources/explorer'
import type { Tablebase } from '../sources/tablebase'

const chapter = (title: string, moves: string, fen?: string) =>
  `[Event "${title}"]\n[StudyName "Curso"]\n[ChapterName "${title}"]\n[Orientation "white"]\n${fen ? `[SetUp "1"]\n[FEN "${fen}"]\n` : ''}\n${moves} *\n`
const fenAfter = (line: string) => playLine(line).fen

// Each position's best lines, from White's side, by the moves that lead to it.
function engineOf(positions: Record<string, [string, number][]>, fallback = 30): Engine {
  const byKey = new Map(
    Object.entries(positions).map(([line, moves]) => [
      positionKey(line.includes('/') ? line : fenAfter(line)),
      moves.map(([san, cp]): EngineLine => ({ san: san.split(' '), cp, mate: null })),
    ]),
  )
  return {
    name: 'fake',
    // A position nobody described is quiet: the course's move is as good as any.
    analyse: async (fen, multiPv) => ({ source: 'fake', depth: 1, lines: (byKey.get(positionKey(fen)) ?? [{ san: ['--'], cp: fallback, mate: null }]).slice(0, multiPv) }),
    close: async () => {},
  }
}

const gamesOf = (positions: Record<string, Record<string, number>>) => {
  const byKey = new Map(Object.entries(positions).map(([line, shares]) => [positionKey(fenAfter(line)), shares]))
  return {
    query: async (fen: string): Promise<ExplorerResult | null> => {
      const shares = byKey.get(positionKey(fen))
      return shares ? { total: 1000, opening: null, moves: Object.entries(shares).map(([san, share]) => ({ san, share, games: 1000 * share, scoreForMover: 0.5 })) } : null
    },
  }
}

const NO_TABLEBASE: Tablebase = { name: 'none', probe: async () => null }

function audit(pgn: string, over: Partial<AuditDeps> = {}) {
  const engine = over.engine ?? engineOf({})
  return auditCourse(readCourse(pgn), {
    engine,
    deepEngine: engine,
    explorer: gamesOf({}),
    tablebase: NO_TABLEBASE,
    language: 'pt',
    waived: new Set(),
    ...over,
  })
}

const LESSON = chapter('Um', '1. e4 e5 2. Bc4 Nc6 3. Nf3')
const AFTER_NC6 = '1.e4 e5 2.Bc4 Cc6'
const CARD = chapter('Um | Crítica: após 2...Cc6', '{Qual?} 3. Nf3', fenAfter(AFTER_NC6))
const ALWAYS = { '1.e4': { e5: 1 }, '1.e4 e5 2.Bc4': { Nc6: 1 } }

describe('auditCourse', () => {
  it('should block a move that loses more than half a pawn, once the deep engine agrees', async () => {
    const shallow = engineOf({ [AFTER_NC6]: [['Qh5', 100], ['Nf3', 20]] })
    const { blocks, worstLoss } = await audit(LESSON, { engine: shallow })
    expect(blocks).toEqual(['lição 1, 3.Cf3: perde 0,80 para 3.Dh5'])
    expect(worstLoss).toBeCloseTo(0.8)

    const deepEngine = engineOf({ [AFTER_NC6]: [['Qh5', 40], ['Nf3', 30]] })
    expect((await audit(LESSON, { engine: shallow, deepEngine })).blocks).toEqual([])
  })

  it('should leave alone a bad move marked as such', async () => {
    const engine = engineOf({ [AFTER_NC6]: [['Qh5', 100], ['Nf3', 20]] })
    expect((await audit(LESSON.replace('3. Nf3', '3. Nf3?'), { engine })).blocks).toEqual([])
  })

  it('should block two answers to one position, and a repeated card', async () => {
    const other = chapter('Dois', '1. e4 e5 2. Bc4 Nc6 3. d3')
    expect((await audit(`${LESSON}\n${other}`)).blocks).toEqual(['lição 1, 3.Cf3: na mesma posição, lição 2, 3.d3'])
    const again = CARD.replaceAll('Um | Crítica: após', 'Um | Armadilha: após')
    const { blocks } = await audit(`${LESSON}\n${CARD}\n${again}`)
    expect(blocks.some((b) => /repete a posição de lição 1, cartão "Crítica/.test(b))).toBe(true)
  })

  it('should block a card with another good answer, unless the course says it is good', async () => {
    const engine = engineOf({ [AFTER_NC6]: [['Nf3', 40], ['d3', 30], ['h4', -100]] })
    const explorer = gamesOf({ ...ALWAYS, [AFTER_NC6]: { Nf3: 0.4, d3: 0.3, h4: 0.3 } })
    expect((await audit(`${LESSON}\n${CARD}`, { engine, explorer })).blocks).toEqual([
      'lição 1, cartão "Crítica: após 2...Cc6": d3 também serve e contaria como erro',
    ])
    const declared = CARD.replace('3. Nf3', '3. Nf3 {[%also d3:0.3]}')
    expect((await audit(`${LESSON}\n${declared}`, { engine, explorer })).blocks).toEqual([])
  })

  it('should block a card almost everybody gets right', async () => {
    const engine = engineOf({ [AFTER_NC6]: [['Nf3', 40], ['h4', -100]] })
    const explorer = gamesOf({ ...ALWAYS, [AFTER_NC6]: { Nf3: 0.95, h4: 0.05 } })
    const { blocks } = await audit(`${LESSON}\n${CARD}`, { engine, explorer })
    expect(blocks).toEqual(['lição 1, cartão "Crítica: após 2...Cc6": não merece cartão, só 5,0% dos jogadores do nível erram'])
  })

  it('should block a rare card only when it comes back for review and nobody waived it', async () => {
    const engine = engineOf({ [AFTER_NC6]: [['Nf3', 40], ['h4', -100]] })
    const explorer = gamesOf({ '1.e4': { e5: 1 }, '1.e4 e5 2.Bc4': { Nc6: 0.004, Nf6: 0.996 }, [AFTER_NC6]: { Nf3: 0.5, h4: 0.5 } })
    const course = `${LESSON}\n${chapter('Dois', '1. e4 e5 2. Bc4 Nf6 3. d3')}`
    const trap = CARD.replaceAll('| Crítica: após', '| Armadilha: após')
    expect((await audit(`${course}\n${CARD}`, { engine, explorer })).blocks).toEqual([])
    expect((await audit(`${course}\n${trap}`, { engine, explorer })).blocks).toEqual([
      'lição 1, cartão "Armadilha: após 2...Cc6": não merece cartão, aparece em 0,40% das partidas (mínimo 0,50%)',
    ])
    const waived = new Set([positionKey(fenAfter(AFTER_NC6))])
    expect((await audit(`${course}\n${trap}`, { engine, explorer, waived })).blocks).toEqual([])
  })

  it('should keep an easy card when the course says why', async () => {
    const engine = engineOf({ [AFTER_NC6]: [['Nf3', 40], ['h4', -100]] })
    const explorer = gamesOf({ ...ALWAYS, [AFTER_NC6]: { Nf3: 0.95, h4: 0.05 } })
    const waived = new Set([positionKey(fenAfter(AFTER_NC6))])
    expect((await audit(`${LESSON}\n${CARD}`, { engine, explorer, waived })).blocks).toEqual([])
  })

  it('should let a waived move lose a little, and still say so, but never a blunder', async () => {
    const waived = new Set([positionKey(fenAfter(AFTER_NC6))])
    const losing = (cp: number) => ({ engine: engineOf({ [AFTER_NC6]: [['d4', cp], ['Nf3', 0]] }) })
    expect((await audit(LESSON, losing(63))).blocks).toHaveLength(1)

    const small = await audit(LESSON, { ...losing(63), waived })
    expect(small.blocks).toEqual([])
    expect(small.warnings).toContainEqual(expect.stringContaining('perde 0,63'))

    expect((await audit(LESSON, { ...losing(140), waived })).blocks).toHaveLength(1)
  })

  it('should block a common reply without an answer, unless waived', async () => {
    const explorer = gamesOf({ '1.e4 e5 2.Bc4': { Nc6: 0.9, d6: 0.1 } })
    const two = `${LESSON}\n${chapter('Dois', '1. e4 e5 2. Bc4 Nf6 3. d3')}`
    expect((await audit(two, { explorer })).blocks).toEqual(['sem resposta para 1.e4 e5 2.Bc4 d6: 10,0% das partidas'])
    const waived = new Set([positionKey(fenAfter('1.e4 e5 2.Bc4 d6'))])
    expect((await audit(two, { explorer, waived })).blocks).toEqual([])
  })

  it('should hold the text to what the engine says', async () => {
    const engine = (cp: number) => engineOf({}, cp)
    const says = (text: string) => LESSON.replace('3. Nf3', `3. Nf3 {${text}}`)
    expect((await audit(says('Temos vantagem decisiva.'), { engine: engine(250) })).blocks).toHaveLength(1)
    expect((await audit(says('Temos vantagem decisiva.'), { engine: engine(320) })).blocks).toEqual([])
    expect((await audit(says('A posição está equilibrada.'), { engine: engine(150) })).blocks).toHaveLength(1)
    const { warnings } = await audit(says('A posição está equilibrada.'), { engine: engine(80) })
    expect(warnings.filter((warning) => !warning.includes('[Next]'))).toHaveLength(1)
    expect((await audit(says('Ficamos melhor.'), { engine: engine(-10) })).blocks).toHaveLength(1)
  })

  it('should check an endgame against the tablebase', async () => {
    const fen = '8/8/8/3k4/8/3K4/3P4/8 w - - 0 1'
    const tablebase: Tablebase = {
      name: 'fake',
      probe: async () => ({ outcome: 'draw', distance: null, moves: [{ san: 'Ke3', uci: 'd3e3', outcome: 'draw', distance: null, mate: null }, { san: 'Kc2', uci: 'd3c2', outcome: 'loss', distance: null, mate: null }] }),
    }
    const lesson = (move: string) => chapter('Final', `1. ${move}`, fen)
    expect((await audit(lesson('Ke3'), { tablebase })).blocks).toEqual([])
    expect((await audit(lesson('Kc2'), { tablebase })).blocks).toEqual(['lição 1, 1.Rc2: a posição está empatada e fica perdida'])
  })
})

// A course is more than its lines: what an opening is, positions to solve, a whole game.
describe('auditCourse of a course in parts', () => {
  const inPart = (part: string, game: string) => game.replace('[Orientation', `[Part "${part}"]\n[Orientation`)
  const withNext = (game: string, san: string) => game.replace('[Orientation', `[Next "Tudo em casa | ${san}: joga a peça"]\n[Orientation`)
  const TWO = `${withNext(LESSON, 'O-O')}\n${withNext(chapter('Dois', '1. e4 e5 2. Bc4 d6 3. d3'), 'Nf3')}`
  const GAME = inPart('games', chapter('Partida', '1. e4 c5 2. Nf3 d6 3. h4'))
  const AFTER_D6 = '1.e4 c5 2.Cf3 d6'

  it('should measure the opening on the lines alone', async () => {
    const start = inPart('start', chapter('O que é', '1. e4'))
    const position = inPart('middlegame', chapter('O plano', '1. Rad1', '6k1/5ppp/8/8/8/8/5PPP/R4RK1 w - - 0 1'))
    const challenge = inPart('middlegame', chapter('Garfo | Desafio 1', '{Dê o mate.} 1. Ra8#', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1').replace('[Orientation', '[Challenge "move"]\n[Orientation'))
    const explorer = gamesOf({ '1.e4': { e5: 1 }, '1.e4 e5 2.Bc4': { Nf6: 0.1, Nc6: 0.5, d6: 0.4 } })
    const { blocks, warnings } = await audit([start, TWO, position, challenge, GAME].join('\n'), { explorer })
    expect(blocks).toEqual(['sem resposta para 1.e4 e5 2.Bc4 Cf6: 10,0% das partidas'])
    expect(warnings).toEqual(['lição 5: 1 desafio(s), que esta conferência não lê (use lessons:challenges)'])
  })

  it('should say which lines end without the next move, and stop one whose next move is bad', async () => {
    expect((await audit(`${LESSON}\n${GAME}`)).warnings).toEqual(['lição 1 sem [Next]: a linha acaba sem dizer o que jogar depois'])
    const engine = (cp: number) => engineOf({ [withTurn(fenAfter(`${AFTER_NC6} 3.Cf3`), 'WHITE')]: [['d3', cp], ['O-O', 0]] })
    expect((await audit(TWO, { engine: engine(40) })).blocks).toEqual([])
    expect((await audit(TWO, { engine: engine(60) })).blocks).toEqual(['lição 1, "E agora?": O-O perde 0,60 para d3'])
    const replied = engineOf({ [fenAfter(`${AFTER_NC6} 3.Cf3 d6`)]: [['d3', 60], ['O-O', 0]] })
    const withReply = TWO.replace('[Orientation', '[NextReply "d6"]\n[Orientation')
    expect((await audit(withReply, { engine: replied })).blocks).toEqual(['lição 1, "E agora?": O-O perde 0,60 para d3'])
  })

  it('should stop a plan the usual reply makes impossible, and let a capture be taken back first', async () => {
    const line = (step: string) =>
      chapter('Um', '1. e4 e5 2. Bc4 Nc6 3. Nf3 d6 4. Nc3 Nf6 5. d4').replace('[Orientation', `[Next "Frase. | ${step}: motivo"]\n[NextReply "exd4"]\n[NextElse "Outra."]\n[Orientation`)
    const about = async (step: string, over = {}) => (await audit(line(step), over)).blocks.filter((block) => block.includes('E agora'))
    expect(await about('dxe5')).toEqual(['lição 1, "E agora?": dxe5 não é possível depois de exd4, a resposta mais comum'])
    const taken = '1.e4 e5 2.Bc4 Cc6 3.Cf3 d6 4.Cc3 Cf6 5.d4 exd4'
    const engine = engineOf({ [fenAfter(taken)]: [['Nxd4', 300], ['O-O', 0]], [withTurn(fenAfter(`${taken} 6.Cxd4`), 'WHITE')]: [['O-O', 0]] })
    expect(await about('O-O', { engine })).toEqual([])

    const simpler = (loss: number, left = 0) => engineOf({ [withTurn(fenAfter(`${taken} 6.Cxd4`), 'WHITE')]: [['Bg5', left + loss], ['O-O', left]] })
    const waived = new Set([positionKey(fenAfter(taken))])
    expect(await about('O-O', { engine: simpler(80) })).toHaveLength(1)
    expect(await about('O-O', { engine: simpler(80), waived })).toEqual([])
    expect(await about('O-O', { engine: simpler(130), waived })).toHaveLength(1)
    expect(await about('O-O', { engine: simpler(130, 600), waived })).toEqual([])
    expect(await about('O-O', { engine: simpler(130, 600) })).toHaveLength(1)
  })

  it('should stop a model game only for a real mistake', async () => {
    const losing = (cp: number) => ({ engine: engineOf({ [AFTER_D6]: [['d4', cp], ['h4', 0]] }) })
    const of = async (cp: number) => {
      const { blocks, warnings } = await audit(`${TWO}\n${GAME}`, losing(cp))
      return [blocks.length, warnings.length]
    }
    expect(await of(45)).toEqual([0, 0])
    expect(await of(80)).toEqual([0, 1])
    expect(await of(130)).toEqual([1, 0])
  })

  it('should let the question of a model game have another good answer', async () => {
    const card = chapter('Partida | Crítica: o ataque', '{Qual?} 3. h4', fenAfter(AFTER_D6))
    const engine = engineOf({ [AFTER_D6]: [['d4', 30], ['h4', 25]] })
    const explorer = gamesOf({ ...ALWAYS, [AFTER_D6]: { d4: 0.6, h4: 0.4 } })
    const about = async (pgn: string) => (await audit(pgn, { engine, explorer })).blocks.filter((block) => block.includes('cartão'))
    expect(await about(`${TWO}\n${GAME}\n${card}`)).toEqual([])
    expect(await about(`${TWO}\n${GAME.replace('games', 'middlegame')}\n${card}`)).not.toEqual([])
  })
})

describe('illegalQuotes', () => {
  const before = fenAfter('1.e4 e5 2.Bc4')
  const after = fenAfter(AFTER_NC6)

  it('should play the quoted lines from the position they start in', () => {
    expect(illegalQuotes('Agora 3.Dh5 Cf6 4.Dxf7# é mate.', before, after, 'pt')).toEqual([])
    expect(illegalQuotes('Agora 3.Dh5 Cf6 4.Dxf6 ganha.', before, after, 'pt')).toEqual(['Qxf6'])
    // From the position before the move, and carrying on from another quoted line.
    expect(illegalQuotes('Se 2...Cf6 3.Cc3, segue; e 3...Bc5 é o normal.', before, after, 'pt')).toEqual([])
    // An earlier moment of the game cannot be placed.
    expect(illegalQuotes('Lembre de 1.d4.', before, after, 'pt')).toEqual([])
  })

  it('should read English and Spanish notation', () => {
    expect(illegalQuotes('Now 3.Nf3 Bc5 is normal.', before, after, 'en')).toEqual([])
    expect(illegalQuotes('Ahora 3.Cf3 Ac5 es normal.', before, after, 'es')).toEqual([])
  })
})
