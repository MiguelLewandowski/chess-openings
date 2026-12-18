import { describe, expect, it } from 'vitest'
import {
  COORD_DAILY_XP_CAP,
  COORD_FAST_MS,
  COORD_ROUND_PLAN,
  COORD_ROUND_SIZE,
  WARMUP_HINT_AFTER,
  WARMUP_SIZE,
  WARMUP_XP,
  buildCoordinateRound,
  buildWarmupRound,
  capCoordinateXp,
  coordinateChoices,
  coordinateCombo,
  coordinateXp,
  flipSquare,
  isCoordinateHit,
  isDarkSquare,
  judgeCoordinateRound,
  scoreCoordinateRound,
  warmupShowsHint,
  type CoordinateAnswer,
  type CoordinateQuestion,
} from '../CoordinateDrill'

// A fixed sequence of "random" numbers, repeated: the rounds come out the same every run.
function sequence(...values: number[]): () => number {
  let i = 0
  return () => values[i++ % values.length]
}

const round = (random = sequence(0.1, 0.7, 0.35, 0.9, 0.55, 0.2)) => buildCoordinateRound(random)

function answers(questions: readonly CoordinateQuestion[], hits: boolean[], ms = 1500): CoordinateAnswer[] {
  return questions.map((question, i) => {
    const right = question.kind === 'square' ? question.target : question.kind === 'file' ? `${question.target}3` : `c${question.target}`
    const wrong = question.kind === 'square' ? flipSquare(question.target) : question.kind === 'file' ? (question.target === 'a' ? 'b3' : 'a3') : question.target === '1' ? 'c2' : 'c1'
    return { question, answer: hits[i] ?? true ? right : wrong, ms }
  })
}

describe('the board itself', () => {
  it('names a1 dark and h1 light ("light on the right")', () => {
    expect(isDarkSquare('a1')).toBe(true)
    expect(isDarkSquare('h1')).toBe(false)
    expect(isDarkSquare('e4')).toBe(false)
    expect(isDarkSquare('d4')).toBe(true)
  })

  it('flips a square to where it sits seen from the other side', () => {
    expect(flipSquare('a1')).toBe('h8')
    expect(flipSquare('e4')).toBe('d5')
  })
})

describe('buildCoordinateRound', () => {
  it('asks 10 questions: columns, then rows, then whole squares', () => {
    const questions = round()
    expect(questions).toHaveLength(COORD_ROUND_SIZE)
    expect(questions.map((q) => q.kind)).toEqual([...COORD_ROUND_PLAN])
    expect(COORD_ROUND_PLAN.slice(0, 4)).toEqual(['file', 'file', 'rank', 'rank'])
    expect(COORD_ROUND_PLAN.slice(4).every((k) => k === 'square')).toBe(true)
  })

  it('gives each kind a valid target', () => {
    for (const q of round(Math.random)) {
      if (q.kind === 'file') expect(q.target).toMatch(/^[a-h]$/)
      if (q.kind === 'rank') expect(q.target).toMatch(/^[1-8]$/)
      if (q.kind === 'square') expect(q.target).toMatch(/^[a-h][1-8]$/)
    }
  })

  it('never asks the same thing twice in a row, even with a stuck random', () => {
    const questions = round(sequence(0.5))
    for (let i = 1; i < questions.length; i++) {
      if (questions[i].kind === questions[i - 1].kind) expect(questions[i].target).not.toBe(questions[i - 1].target)
    }
  })

  it('passes its own judge', () => {
    for (let n = 0; n < 20; n++) {
      const questions = round(Math.random)
      expect(judgeCoordinateRound({ mode: 'find', side: 'white', answers: answers(questions, []) })).toBe('ok')
    }
  })
})

describe('isCoordinateHit', () => {
  it('takes any square of the column (find) or the letter itself (name)', () => {
    const q: CoordinateQuestion = { kind: 'file', target: 'e' }
    expect(isCoordinateHit(q, 'e1')).toBe(true)
    expect(isCoordinateHit(q, 'e8')).toBe(true)
    expect(isCoordinateHit(q, 'e')).toBe(true)
    expect(isCoordinateHit(q, 'd4')).toBe(false)
    expect(isCoordinateHit(q, 'f')).toBe(false)
  })

  it('takes any square of the row or the number itself', () => {
    const q: CoordinateQuestion = { kind: 'rank', target: '4' }
    expect(isCoordinateHit(q, 'a4')).toBe(true)
    expect(isCoordinateHit(q, '4')).toBe(true)
    expect(isCoordinateHit(q, 'd5')).toBe(false)
  })

  it('wants the exact square, never its mirror', () => {
    const q: CoordinateQuestion = { kind: 'square', target: 'e4' }
    expect(isCoordinateHit(q, 'e4')).toBe(true)
    expect(isCoordinateHit(q, 'd5')).toBe(false)
    expect(isCoordinateHit(q, '')).toBe(false)
  })
})

describe('coordinateChoices', () => {
  it('offers four distinct names with the right one among them', () => {
    for (const q of round(Math.random)) {
      const choices = coordinateChoices(q, Math.random)
      expect(choices).toHaveLength(4)
      expect(new Set(choices).size).toBe(4)
      expect(choices).toContain(q.target)
    }
  })

  it('includes the square as read from the other side, the classic beginner slip', () => {
    expect(coordinateChoices({ kind: 'square', target: 'e4' }, sequence(0.3))).toContain('d5')
    expect(coordinateChoices({ kind: 'file', target: 'b' }, sequence(0.3))).toContain('g')
    expect(coordinateChoices({ kind: 'rank', target: '2' }, sequence(0.3))).toContain('7')
  })

  it('keeps the choices of the kind asked', () => {
    expect(coordinateChoices({ kind: 'file', target: 'c' }, Math.random).every((c) => /^[a-h]$/.test(c))).toBe(true)
    expect(coordinateChoices({ kind: 'rank', target: '5' }, Math.random).every((c) => /^[1-8]$/.test(c))).toBe(true)
    expect(coordinateChoices({ kind: 'square', target: 'a1' }, Math.random).every((c) => /^[a-h][1-8]$/.test(c))).toBe(true)
  })
})

describe('coordinateCombo', () => {
  it('counts quick right answers in a row; a miss or a slow answer breaks it', () => {
    const fast = COORD_FAST_MS - 1
    expect(coordinateCombo([{ hit: true, ms: fast }, { hit: true, ms: fast }, { hit: true, ms: fast }])).toEqual({ combo: 3, best: 3 })
    expect(coordinateCombo([{ hit: true, ms: fast }, { hit: true, ms: fast }, { hit: false, ms: fast }, { hit: true, ms: fast }])).toEqual({ combo: 1, best: 2 })
    expect(coordinateCombo([{ hit: true, ms: fast }, { hit: true, ms: COORD_FAST_MS + 1 }])).toEqual({ combo: 0, best: 1 })
  })
})

describe('scoreCoordinateRound', () => {
  it('counts the right answers, with no pass mark', () => {
    const questions = round()
    const score = scoreCoordinateRound(answers(questions, [true, true, true, true, true, true, true, false, false, false]))
    expect(score).toMatchObject({ correct: 7, total: 10 })
    expect(score).not.toHaveProperty('passed')
  })

  it('pays a little more for a quick combo than for the same right answers done slowly', () => {
    const questions = round()
    const quick = scoreCoordinateRound(answers(questions, [], 1000))
    const slow = scoreCoordinateRound(answers(questions, [], COORD_FAST_MS + 500))
    expect(quick.bestCombo).toBe(10)
    expect(slow.bestCombo).toBe(0)
    expect(quick.xp).toBeGreaterThan(slow.xp)
    expect(slow.xp).toBeGreaterThan(0)
  })

  it('keeps the XP of a round small', () => {
    expect(coordinateXp(10, 10)).toBeLessThanOrEqual(7)
    expect(coordinateXp(0, 0)).toBe(0)
  })
})

describe('capCoordinateXp', () => {
  const now = new Date('2026-12-18T15:00:00Z')
  it('stops paying past the daily cap, on the Brasília calendar', () => {
    expect(capCoordinateXp(5, [], now)).toBe(5)
    expect(capCoordinateXp(5, [{ at: now, xp: COORD_DAILY_XP_CAP - 2 }], now)).toBe(2)
    expect(capCoordinateXp(5, [{ at: now, xp: COORD_DAILY_XP_CAP }], now)).toBe(0)
    expect(capCoordinateXp(5, [{ at: new Date('2026-12-17T15:00:00Z'), xp: COORD_DAILY_XP_CAP }], now)).toBe(5)
  })
})

describe('judgeCoordinateRound', () => {
  const questions = round()
  const ok = { mode: 'find' as const, side: 'white' as const, answers: answers(questions, []) }

  it('accepts a whole round of either mode and side', () => {
    expect(judgeCoordinateRound(ok)).toBe('ok')
    expect(judgeCoordinateRound({ ...ok, side: 'black' })).toBe('ok')
    const named = questions.map((question) => ({ question, answer: question.target, ms: 2000 }))
    expect(judgeCoordinateRound({ mode: 'name', side: 'white', answers: named })).toBe('ok')
  })

  it('refuses a round of the wrong size or out of the plan', () => {
    expect(judgeCoordinateRound({ ...ok, answers: ok.answers.slice(1) })).toBe('size')
    const swapped = [ok.answers[4], ...ok.answers.slice(1, 4), ok.answers[0], ...ok.answers.slice(5)]
    expect(judgeCoordinateRound({ ...ok, answers: swapped })).toBe('plan')
  })

  it('refuses targets and answers that are not on the board', () => {
    const bad = [...ok.answers]
    bad[5] = { ...bad[5], question: { kind: 'square', target: 'i9' } }
    expect(judgeCoordinateRound({ ...ok, answers: bad })).toBe('target')
    const off = [...ok.answers]
    off[5] = { ...off[5], answer: 'z0' }
    expect(judgeCoordinateRound({ ...ok, answers: off })).toBe('answer')
    // A name answered with a square in the "say the name" mode, and the other way round.
    const named = [...ok.answers]
    named[0] = { ...named[0], answer: 'e' }
    expect(judgeCoordinateRound({ ...ok, answers: named })).toBe('answer')
  })

  it('refuses unknown modes, sides and impossible times', () => {
    expect(judgeCoordinateRound({ ...ok, mode: 'guess' as never })).toBe('mode')
    expect(judgeCoordinateRound({ ...ok, side: 'red' as never })).toBe('side')
    const negative = [...ok.answers]
    negative[2] = { ...negative[2], ms: -5 }
    expect(judgeCoordinateRound({ ...ok, answers: negative })).toBe('time')
  })

  it('refuses the same target twice in a row (a round the app never builds)', () => {
    const twice = [...ok.answers]
    twice[5] = { ...twice[5], question: { ...twice[4].question } }
    expect(judgeCoordinateRound({ ...ok, answers: twice })).toBe('plan')
  })
})

describe('the warmup (the trail step)', () => {
  const warmup = (misses: number[] = []) =>
    buildWarmupRound(sequence(0.1, 0.8, 0.4, 0.6, 0.3)).map((question, i) => ({ question, answer: question.target, ms: 2500, misses: misses[i] ?? 0 }))

  it('asks five whole squares, the near rows first', () => {
    const questions = buildWarmupRound(Math.random)
    expect(questions).toHaveLength(WARMUP_SIZE)
    expect(questions.every((q) => q.kind === 'square')).toBe(true)
    expect(questions.slice(0, 2).every((q) => ['1', '2'].includes(q.target[1]))).toBe(true)
    expect(questions.slice(2, 4).every((q) => ['3', '4'].includes(q.target[1]))).toBe(true)
    expect(new Set(questions.map((q) => q.target)).size).toBe(WARMUP_SIZE)
  })

  it('starts near the student on the Black side too', () => {
    const questions = buildWarmupRound(Math.random, 'black')
    expect(questions.slice(0, 2).every((q) => ['7', '8'].includes(q.target[1]))).toBe(true)
  })

  it('never repeats a square, even with a stuck random', () => {
    const questions = buildWarmupRound(sequence(0.5))
    expect(new Set(questions.map((q) => q.target)).size).toBe(WARMUP_SIZE)
  })

  it('blinks the right square after two misses', () => {
    expect(WARMUP_HINT_AFTER).toBe(2)
    expect(warmupShowsHint(1)).toBe(false)
    expect(warmupShowsHint(2)).toBe(true)
  })

  it('is never failed: any misses still finish it, with the same small XP', () => {
    const clean = scoreCoordinateRound(warmup(), 'warmup')
    const shaky = scoreCoordinateRound(warmup([3, 5, 2, 4, 6]), 'warmup')
    expect(clean).toMatchObject({ correct: 5, total: 5, xp: WARMUP_XP })
    expect(shaky).toMatchObject({ correct: 0, total: 5, xp: WARMUP_XP })
    expect(judgeCoordinateRound({ kind: 'warmup', mode: 'find', side: 'white', answers: warmup([3, 5, 2, 4, 6]) })).toBe('ok')
  })

  it('refuses a warmup not finished, of the wrong size or mode', () => {
    const answersOk = warmup()
    expect(judgeCoordinateRound({ kind: 'warmup', mode: 'find', side: 'white', answers: answersOk.slice(1) })).toBe('size')
    expect(judgeCoordinateRound({ kind: 'warmup', mode: 'name', side: 'white', answers: answersOk })).toBe('mode')
    const unfinished = [...answersOk]
    unfinished[1] = { ...unfinished[1], answer: flipSquare(unfinished[1].question.target) }
    expect(judgeCoordinateRound({ kind: 'warmup', mode: 'find', side: 'white', answers: unfinished })).toBe('answer')
    const negative = [...answersOk]
    negative[0] = { ...negative[0], misses: -1 }
    expect(judgeCoordinateRound({ kind: 'warmup', mode: 'find', side: 'white', answers: negative })).toBe('answer')
    expect(judgeCoordinateRound({ kind: 'other' as never, mode: 'find', side: 'white', answers: answersOk })).toBe('kind')
  })
})
