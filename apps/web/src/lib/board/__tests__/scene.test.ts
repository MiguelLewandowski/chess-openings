import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { nextScene, readPosition, setScene, type Scene } from '../scene'
import type { Square } from '../squares'

const START = new Chess().fen()
const on = (scene: Scene, square: Square) => scene.pieces.find((piece) => piece.square === square)
const id = (scene: Scene, square: Square) => on(scene, square)?.id
const moved = (scene: Scene) => scene.pieces.filter((piece) => piece.moved).map((piece) => piece.square).sort()

// The scene must always be the position, whatever way it came.
function expectShown(scene: Scene, fen: string) {
  expect(Object.fromEntries(scene.pieces.map((p) => [p.square, p.code]))).toEqual(Object.fromEntries(readPosition(fen)))
  const ids = [...scene.pieces, ...scene.taken].map((p) => p.id)
  expect(new Set(ids).size).toBe(ids.length)
}

function after(from: string, ...moves: string[]) {
  const chess = new Chess(from)
  for (const move of moves) chess.move(move)
  return chess.fen()
}

function step(from: string, move: string) {
  const before = setScene(from, 'white')
  const fen = after(from, move)
  const scene = nextScene(before, fen, 'white')
  expectShown(scene, fen)
  return { before, scene, back: nextScene(scene, from, 'white') }
}

describe('from one position to the next', () => {
  it('keeps the piece that moved, and only it moves', () => {
    const { before, scene, back } = step(START, 'Nf3')
    expect(id(scene, 'f3')).toBe(id(before, 'g1'))
    expect(moved(scene)).toEqual(['f3'])
    expect(id(back, 'g1')).toBe(id(before, 'g1'))
    expect(moved(back)).toEqual(['g1'])
  })

  it('tells apart two pieces that could look alike', () => {
    const { before, scene } = step('4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 'Rh7')
    expect(id(scene, 'h7')).toBe(id(before, 'h1'))
    expect(id(scene, 'a1')).toBe(id(before, 'a1'))
  })

  it('takes: the piece taken is the one that fades, and it returns on the way back', () => {
    const fen = after(START, 'e4', 'd5')
    const { before, scene, back } = step(fen, 'exd5')
    expect(id(scene, 'd5')).toBe(id(before, 'e4'))
    expect(scene.taken.map((p) => [p.code, p.square])).toEqual([['bp', 'd5']])
    expectShown(back, fen)
    expect(back.taken).toEqual([])
    expect(id(back, 'e4')).toBe(id(before, 'e4'))
  })

  it('takes en passant: the pawn that goes is beside', () => {
    const { before, scene } = step(after(START, 'e4', 'a6', 'e5', 'd5'), 'exd6')
    expect(id(scene, 'd6')).toBe(id(before, 'e5'))
    expect(scene.taken.map((p) => p.square)).toEqual(['d5'])
  })

  it.each([
    ['O-O', 'g1', 'h1', 'f1'],
    ['O-O-O', 'c1', 'a1', 'd1'],
  ] as const)('castles %s: king and rook move', (move, king, rookFrom, rookTo) => {
    const { before, scene, back } = step('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', move)
    expect(id(scene, king)).toBe(id(before, 'e1'))
    expect(id(scene, rookTo)).toBe(id(before, rookFrom))
    expect(id(back, 'e1')).toBe(id(before, 'e1'))
    expect(id(back, rookFrom)).toBe(id(before, rookFrom))
  })

  it('promotes: the pawn arrives as a queen, taking or not, and walks back as a pawn', () => {
    const fen = '1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1'
    for (const move of ['a8=Q', 'axb8=Q']) {
      const { before, scene, back } = step(fen, move)
      const to = move.startsWith('axb') ? 'b8' : 'a8'
      expect(id(scene, to)).toBe(id(before, 'a7'))
      expect(on(scene, to)?.code).toBe('wq')
      expect(id(back, 'a7')).toBe(id(before, 'a7'))
      expectShown(back, fen)
    }
  })

  it('follows a move and its answer at once', () => {
    const before = setScene(START, 'white')
    const fen = after(START, 'e4', 'e5')
    const scene = nextScene(before, fen, 'white')
    expect(moved(scene)).toEqual(['e4', 'e5'])
    expect(id(scene, 'e4')).toBe(id(before, 'e2'))
  })

  it('sets up at once a position that has nothing to do with the one before', () => {
    const before = setScene('r4rk1/pp3ppp/2n1b3/3p4/3P4/2N1B3/PP3PPP/R4RK1 w - - 0 1', 'white')
    const scene = nextScene(before, START, 'white')
    expect(moved(scene)).toEqual([])
    expect(scene.taken).toEqual([])
    const old = new Set(before.pieces.map((p) => p.id))
    expect(scene.pieces.some((p) => old.has(p.id))).toBe(false)
    expectShown(scene, START)
  })

  it('sets up again when the board turns', () => {
    const before = setScene(START, 'white')
    const turned = nextScene(before, START, 'black')
    expect(moved(turned)).toEqual([])
    expect(id(turned, 'e2')).not.toBe(id(before, 'e2'))
  })

  // Whole games played at random, forwards and back, by one and two at a time.
  it('never leaves a stray or a double piece in whole games', () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let game = 0; game < 3; game++) {
      const chess = new Chess()
      const fens = [chess.fen()]
      while (!chess.isGameOver() && fens.length < 90) {
        const moves = chess.moves()
        chess.move(moves[Math.floor(random() * moves.length)])
        fens.push(chess.fen())
      }
      let scene = setScene(fens[0], 'white')
      let at = 0
      for (let i = 0; i < 150; i++) {
        at = Math.min(fens.length - 1, Math.max(0, at + [1, 1, 1, 2, -1, -2][Math.floor(random() * 6)]))
        const same = scene.turn
        scene = nextScene(scene, fens[at], 'white')
        expect(scene.turn).toBe(same + 1)
        expectShown(scene, fens[at])
      }
    }
  })

  it('knows the mover in every legal move of a game', () => {
    const chess = new Chess()
    let seed = 11
    for (let i = 0; i < 50 && !chess.isGameOver(); i++) {
      const fen = chess.fen()
      const legal = chess.moves({ verbose: true })
      for (const move of legal) {
        const before = setScene(fen, 'black')
        const scene = nextScene(before, move.after, 'black')
        expect(id(scene, move.to), `${fen} ${move.san}`).toBe(id(before, move.from))
        expect(scene.taken.length, move.san).toBe(move.captured ? 1 : 0)
      }
      seed = (seed * 16807) % 2147483647
      chess.move(legal[seed % legal.length].san)
    }
  })
})
