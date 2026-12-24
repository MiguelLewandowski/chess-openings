import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { formatCp, parseUciInfo, studentCp } from '../sources/engine'
import { DiskCache } from '../sources/cache'
import { LichessExplorer, normalizeExplorer, ratingBuckets } from '../sources/explorer'
import { STARTING_FEN } from '../chess/types'

describe('parseUciInfo', () => {
  it('should read depth, multipv, score and pv', () => {
    const info = parseUciInfo('info depth 20 seldepth 28 multipv 2 score cp -35 nodes 1000 nps 1 time 5 pv e7e5 g1f3 b8c6')
    expect(info).toEqual({ depth: 20, multipv: 2, cp: -35, mate: null, pv: ['e7e5', 'g1f3', 'b8c6'] })
  })

  it('should read mate scores', () => {
    expect(parseUciInfo('info depth 12 score mate 3 pv d1h5')?.mate).toBe(3)
  })

  it('should ignore lines without a principal variation', () => {
    expect(parseUciInfo('info depth 5 currmove e2e4 currmovenumber 1')).toBeNull()
    expect(parseUciInfo('bestmove e2e4')).toBeNull()
  })
})

describe('studentCp', () => {
  it('should flip White-relative scores for a Black student', () => {
    expect(studentCp({ san: ['e4'], cp: 30, mate: null }, 'w')).toBe(30)
    expect(studentCp({ san: ['e4'], cp: 30, mate: null }, 'b')).toBe(-30)
  })

  it('should turn mates into large scores and describe them in words', () => {
    const cp = studentCp({ san: ['Qh5'], cp: null, mate: 2 }, 'w')
    expect(cp).toBeGreaterThan(9_000)
    expect(formatCp(cp)).toBe('mate a favor')
    expect(formatCp(-35)).toBe('-0.35')
  })
})

describe('normalizeExplorer', () => {
  it('should compute share and score from the side to move', () => {
    const result = normalizeExplorer(
      {
        white: 60,
        draws: 20,
        black: 20,
        opening: null,
        moves: [
          { san: 'e4', white: 50, draws: 10, black: 15 },
          { san: 'd4', white: 10, draws: 10, black: 5 },
        ],
      },
      STARTING_FEN,
    )
    expect(result.total).toBe(100)
    expect(result.moves[0].share).toBeCloseTo(0.75)
    expect(result.moves[0].scoreForMover).toBeCloseTo((50 + 5) / 75)
  })
})

describe('LichessExplorer', () => {
  it('should ask for the games of the course band, and call it by its name', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'explorer-'))
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(new URL(url).searchParams.get('ratings') ?? '')
      return new Response(JSON.stringify({ white: 1, draws: 0, black: 0, moves: [], opening: null }), { status: 200 })
    })
    try {
      const explorer = new LichessExplorer('token', new DiskCache(dir), ratingBuckets('1000-1600'))
      await explorer.query(STARTING_FEN, 'amateurs')
      // The same position by another move order is the same question.
      await explorer.query(STARTING_FEN.replace('0 1', '4 9'), 'amateurs')
      expect(asked).toEqual(['1000,1200,1400'])
      expect(explorer.ratings).toBe('1000–1599')
    } finally {
      vi.unstubAllGlobals()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('should not cache a failed request, so the next run asks again', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'explorer-'))
    const ok = { white: 6, draws: 2, black: 2, moves: [{ san: 'd4', white: 6, draws: 2, black: 2 }], opening: null }
    const responses = [new Response('', { status: 503 }), new Response(JSON.stringify(ok), { status: 200 })]
    vi.stubGlobal('fetch', async () => responses.shift())
    try {
      const explorer = new LichessExplorer('token', new DiskCache(dir), [1000, 1200, 1400])
      expect(await explorer.query(STARTING_FEN, 'masters')).toBeNull()
      expect((await explorer.query(STARTING_FEN, 'masters'))?.total).toBe(10)
      // ...and a success is cached: no third request.
      expect((await explorer.query(STARTING_FEN, 'masters'))?.total).toBe(10)
    } finally {
      vi.unstubAllGlobals()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('should stop asking for the rest of the run once the service does not answer', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'explorer-'))
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      throw new TypeError('fetch failed')
    })
    try {
      const explorer = new LichessExplorer('token', new DiskCache(dir), [1000, 1200, 1400])
      expect(await explorer.query(STARTING_FEN, 'masters')).toBeNull()
      const callsAfterFirst = calls
      const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
      expect(await explorer.query(afterE4, 'amateurs')).toBeNull()
      expect(calls).toBe(callsAfterFirst)
    } finally {
      vi.unstubAllGlobals()
      await rm(dir, { recursive: true, force: true })
    }
  }, 15_000)
})
