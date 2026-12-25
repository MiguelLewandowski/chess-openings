import { readFileSync } from 'node:fs'
import { popularMistakes, type MoveAlternatives } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { askOf, damageOf, MATE_MISSED } from '../reasons'
import { solvedAnswer } from '../solved'
import { fromLichessAnswer, type LichessTablebaseAnswer, type Tablebase } from '../sources/tablebase'
import { CASES, LADDER, LOOSE_ROOK, LOST, MATE_NOW, OUTSIDE_PASSER, SQUARE, STALEMATE_CHECK, STALEMATE_TRAP } from './solved-cases'

const recorded = JSON.parse(readFileSync(new URL('./fixtures/solved.json', import.meta.url), 'utf8')) as Record<string, LichessTablebaseAnswer>
const tablebase: Tablebase = {
  name: 'gravada',
  async probe(fen) {
    if (!recorded[fen]) throw new Error(`posição não gravada: ${fen}`)
    return fromLichessAnswer(recorded[fen])
  },
}

const judge = async ({ fen, san, prompt = '' }: { fen: string; san: string; prompt?: string }): Promise<MoveAlternatives> => (await solvedAnswer(fen, san, tablebase, { ask: askOf(prompt, san) }))!.alternatives
const sans = (list: { san: string }[] = []) => list.map((m) => m.san)
const mistake = (answer: MoveAlternatives, san: string) => popularMistakes(answer).find((m) => m.san === san)

// Judging every move of a position takes seconds on a busy machine.
describe('the other moves of a solved position', { timeout: 60_000 }, () => {
  it('should put first the stalemate that looks like a win, which has no line after it', async () => {
    const answer = await judge(STALEMATE_TRAP)
    expect(answer.miss[0]).toEqual({ san: 'Qc7', share: 0, loss: 10, line: [], why: 'Afoga o rei preto: ele não está em xeque e não tem lance. É empate.' })
    expect(sans(answer.also)).toEqual(expect.arrayContaining(['Ka6', 'Kc6']))
  })

  it('should say that a much slower win still wins, and how much slower it is', async () => {
    const answer = await judge(LADDER)
    expect(answer.also.length).toBeGreaterThan(0)
    expect(answer.miss).toEqual([])
    expect(mistake(answer, 'Kb2')).toMatchObject({ loss: 0, why: expect.stringMatching(/^Ainda ganha, mas entrega a torre: são \d+ lances a mais até o mate\.$/) })
    for (const slip of answer.slip!) expect(slip.why).toMatch(/^Ainda ganha/)
  })

  it('should not refuse a slower win the course itself plays in another lesson', async () => {
    const { alternatives } = (await solvedAnswer(LADDER.fen, LADDER.san, tablebase, { taught: ['Kb2'] }))!
    expect(sans(alternatives.also)).toContain('Kb2')
  })

  it('should not settle for a win where there was mate at once', async () => {
    const answer = await judge(MATE_NOW)
    expect(answer.also).toEqual([])
    expect(new Set(answer.slip!.map((m) => m.why))).toEqual(new Set([MATE_MISSED]))
  })

  it('should show the pawn getting home when the king steps out of the square', async () => {
    const answer = await judge(SQUARE)
    expect(answer.also).toEqual([])
    expect(mistake(answer, 'Kb4')).toMatchObject({ loss: 10, why: 'O rei não alcança mais o peão, que corre até g8 e vira dama.' })
  })

  it('should tell a win thrown away from one that is only given a pawn less', async () => {
    const answer = await judge(OUTSIDE_PASSER)
    for (const miss of answer.miss) expect(miss.loss).toBe(10)
    for (const slip of answer.slip ?? []) expect(slip.why).toMatch(/^Ainda ganha/)
  })

  it('should accept every move that keeps the win when nobody can count the moves to mate', async () => {
    const answer = await judge(LOOSE_ROOK)
    expect(sans(answer.also)).toContain('Rb5')
    expect(answer.miss.length).toBeLessThanOrEqual(6)
  })

  it('should not say that a lost position has other good moves, only the ones that resist as long', async () => {
    const answer = await judge(LOST)
    expect(answer.miss).toEqual([])
    expect(answer.slip).toBeUndefined()
  })

  it('should only write lines that can be played, and reasons that fit', async () => {
    for (const position of CASES) {
      for (const m of popularMistakes(await judge(position))) {
        const chess = new Chess(position.fen)
        for (const san of [m.san, ...m.line]) expect(() => chess.move(san)).not.toThrow()
        expect(m.line.length > 0 || chess.isGameOver()).toBe(true)
        expect(m.why!.length).toBeLessThanOrEqual(140)
      }
    }
  })
})

describe('what the exercise asks for', () => {
  it('should only count when the move of the course does it', () => {
    expect(askOf('Capture o peão de a7 com a sua torre.', 'Rxa7')?.obeys('Ra5')).toBe(false)
    expect(askOf('Tome a oposição sempre que o rei branco chegar.', 'Kd8')).toBeNull()
    expect(askOf('Dê xeque com a outra torre em b6.', 'Rb6+')?.what).toBe('o xeque')
    expect(askOf('Dê xeques de longe, pela lateral.', 'Rb6+')).toBeNull()
    expect(askOf('Agora mova o bispo para qualquer casa aonde ele consiga ir.', 'Bf4')?.obeys('Bd8')).toBe(true)
    expect(askOf('Agora mova o bispo para qualquer casa aonde ele consiga ir.', 'Bf4')?.obeys('Ke2')).toBe(false)
    expect(askOf('Hora de proteger o rei. Faça o roque.', 'O-O')?.obeys('O-O-O')).toBe(true)
    expect(askOf('Leve o peão até a última fileira para promovê-lo.', 'b8=Q')?.obeys('b8=R')).toBe(false)
  })

  it('should turn another good move into a slip that says what was asked', async () => {
    const answer = await judge(STALEMATE_CHECK)
    expect(answer.also.every((m) => m.san.endsWith('+'))).toBe(true)
    expect(answer.slip!.map((m) => m.why)).toContain('É um bom lance, mas aqui o exercício pede o xeque.')
  })
})

describe('the damage read off the board', () => {
  it('should not call a fair trade a gift', () => {
    // With the rook on d1, White takes back on d5.
    expect(damageOf('4k3/8/4b3/8/8/2N5/8/3RK3 w - - 0 1', 'Nd5', ['Bxd5', 'Rxd5'])).toBeNull()
    expect(damageOf('4k3/8/4b3/8/8/2N5/8/4K3 w - - 0 1', 'Nd5', ['Bxd5'])).toBe('Entrega o cavalo: o bispo o toma em d5.')
  })

  it('should not say a piece is lost when it was traded', () => {
    expect(damageOf('5B2/8/2k5/4p3/2P1P1K1/4b3/8/8 w - - 0 1', 'Kf3', ['Bc5', 'Bxc5', 'Kxc5'])).toBeNull()
  })
})
