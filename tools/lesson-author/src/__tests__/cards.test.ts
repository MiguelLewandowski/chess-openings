import { positionKey } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { chainFromSans, DEFAULT_CARDS, mineCards, positionHomes, type CardSource } from '../cards'
import { materialAfter } from '../enrich'
import { playLine, readRepertoireText } from '../pgn/lines'
import type { Engine } from '../sources/engine'

const fenAfter = (line: string) => playLine(line).fen
const keyAfter = (line: string) => positionKey(fenAfter(line))

const REPERTOIRE = `# Bispo
cor: brancas

## Berlinense
1.e4 e5 2.Bc4 Cf6 3.d3 Bc5 4.Cf3
1.e4 e5 2.Bc4 Cf6 3.d3 d5 4.exd5

## Clássica
1.e4 e5 2.Bc4 Bc5 3.Cf3
1.e4 e5 2.Bc4 Cf6 3.d3 Bc5 4.Cf3
`
const chapters = readRepertoireText(REPERTOIRE).chapters

interface World {
  engine?: Record<string, [san: string, cp: number][]> // by the moves before the position
  games?: Record<string, Record<string, number>>
  reach?: Record<string, number>
}

const byPosition = <T,>(record: Record<string, T>) => new Map(Object.entries(record).map(([line, value]) => [keyAfter(line), value]))

function sourceOf({ engine = {}, games = {}, reach = {} }: World): CardSource {
  const [lines, shares] = [byPosition(engine), byPosition(games)]
  const fake: Engine = {
    name: 'fake',
    analyse: async (fen, multiPv) => {
      const moves = lines.get(positionKey(fen)) ?? new Chess(fen).moves().slice(0, 1).map((san): [string, number] => [san, 20])
      return { source: 'fake', depth: 1, lines: moves.slice(0, multiPv).map(([san, cp]) => ({ san: san.split(' '), cp, mate: null })) }
    },
    close: async () => {},
  }
  return {
    engine: fake,
    explorer: {
      query: async (fen) => {
        const moves = shares.get(positionKey(fen))
        return moves ? { total: 1000, opening: null, moves: Object.entries(moves).map(([san, share]) => ({ san, share, games: 1000 * share, scoreForMover: 0.5 })) } : null
      },
    },
    players: '1200–1399',
    reach: byPosition(reach),
    homes: positionHomes(chapters),
  }
}

const AFTER_BC5 = '1.e4 e5 2.Bc4 Cf6 3.d3 Bc5'
const AFTER_D5 = '1.e4 e5 2.Bc4 Cf6 3.d3 d5'
const cardsOf = async (index: number, world: World) => mineCards(chapters[index], sourceOf(world))

describe('mineCards', () => {
  // 30% of the players lose a pawn and a half in the position after 3...d5, a variation.
  const hard: World = {
    engine: { [AFTER_D5]: [['exd5', 40], ['Nf3', -110]] },
    games: { [AFTER_D5]: { exd5: 0.7, Nf3: 0.3 } },
    reach: { [AFTER_D5]: 0.02 },
  }

  it('should drill a position people meet and get wrong, even in a variation', async () => {
    const [card, ...rest] = await cardsOf(0, hard)
    expect(rest).toEqual([])
    expect(card).toMatchObject({ kind: 'CRITICAL', title: 'Crítica: após 3...d5', id: 'c1-card1', initialFen: fenAfter(AFTER_D5) })
    expect(card.roots[0].san).toBe('exd5')
    expect(card.reason).toBe('Aparece em 2,0% das partidas, e 30,0% dos jogadores de 1200–1399 erram o lance.')
  })

  it('should leave out what is rare or what players solve on their own', async () => {
    expect(await cardsOf(0, { ...hard, reach: { [AFTER_D5]: 0.004 } })).toEqual([])
    expect(await cardsOf(0, { ...hard, games: { [AFTER_D5]: { exd5: 0.92, Nf3: 0.08 } } })).toEqual([])
    // 12% go wrong: only worth it when there is a single good move.
    const some = { [AFTER_D5]: { exd5: 0.88, Nf3: 0.12 } }
    expect(await cardsOf(0, { ...hard, games: some })).toHaveLength(1)
    expect(await cardsOf(0, { ...hard, games: some, engine: { [AFTER_D5]: [['exd5', 40], ['Bb3', 20], ['Nf3', -110]] } })).toEqual([])
  })

  it('should drill a position once in the course, in the first lesson that has it', async () => {
    const shared: World = {
      engine: { [AFTER_BC5]: [['Nf3', 40], ['Qh5', -200]] },
      games: { [AFTER_BC5]: { Nf3: 0.5, Qh5: 0.5 } },
      reach: { [AFTER_BC5]: 0.1 },
    }
    expect(await cardsOf(0, shared)).toHaveLength(1)
    expect(await cardsOf(1, shared)).toEqual([])
  })

  it('should turn a popular mistake without a line into a trap, with the engine line as the answer', async () => {
    const line = '1.e4 e5 2.Bc4 Cf6 3.d3'
    const world: World = {
      engine: { [line]: [['Bc5', 20]], [`${line} Cxe4`]: [['dxe4 d6 Nf3 Be7', 320], ['Nf3', 20]] },
      games: { [line]: { Bc5: 0.8, d5: 0.1, Nxe4: 0.1 }, [`${line} Cxe4`]: { dxe4: 0.7, Nf3: 0.3 } },
      reach: { '1.e4 e5 2.Bc4 Cf6': 0.4 },
    }
    const [card] = await cardsOf(0, world)
    expect(card).toMatchObject({ kind: 'TRAP', title: 'Armadilha: 3...Cxe4?' })
    expect([card.roots[0].san, card.roots[0].children[0].san]).toEqual(['dxe4', 'd6'])
    // 40% × 10% of the games.
    expect(card.reason).toContain('Aparece em 4,0% das partidas')
    expect(await mineCards(chapters[0], sourceOf(world), { ...DEFAULT_CARDS, maxTraps: 0 })).toEqual([])
  })
})

describe('chainFromSans', () => {
  it('should build a single line and stop at an illegal move', () => {
    const [root] = chainFromSans('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e4', 'e5', 'Ke3', 'Nf3'], 'k')
    expect(root.san).toBe('e4')
    expect(root.children[0].san).toBe('e5')
    expect(root.children[0].children).toHaveLength(0)
  })
})

describe('materialAfter', () => {
  it('should give the absolute balance at the end of a line, even mid-exchange', () => {
    // 1.e4 e5 2.Bc4 Nf6 3.d3 c6 4.Nf3 d5 5.Bb3 Bd6 6.Nc3 dxe4 7.Ng5 O-O 8.Ngxe4 Nxe4:
    // Black has just taken a knight. 9.Bxf7+ Rxf7 10.Nxe4 leaves White a piece for a pawn.
    const chess = new Chess()
    for (const san of ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'c6', 'Nf3', 'd5', 'Bb3', 'Bd6', 'Nc3', 'dxe4', 'Ng5', 'O-O', 'Ngxe4', 'Nxe4']) chess.move(san)
    expect(materialAfter(chess.fen(), ['Bxf7+', 'Rxf7', 'Nxe4'], 'w')).toBe(-2)
    expect(materialAfter(chess.fen(), ['Nxe4'], 'w')).toBe(0)
    expect(materialAfter(chess.fen(), ['Nxe4', 'Ke3'], 'w')).toBeNull()
  })
})
