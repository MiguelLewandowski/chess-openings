import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from '../TutorialSequence'
import { PUZZLE_THEMES } from '../PuzzleTheme'
import { ODDS_STARTS } from '../GameStart'
import { FIRST_STEPS, FUNDAMENTALS } from '../TrailLessons'
import {
  BEGINNER_TRAIL,
  TRAIL_BLOCK_SINCE,
  TRAIL_COURSES,
  TRAIL_PUZZLE_THEMES,
  beginnerTrailProgress,
  botLevelRating,
  emptyTrailFacts,
  trailAdvance,
  trailBotGame,
  trailNextFrom,
  trailPuzzleFacts,
  trailStepOfLesson,
  type RecordedPuzzleAnswer,
  type TrailFacts,
} from '../BeginnerTrail'

// Every lesson the trail names, completed or not, with a made-up id per course and order.
function lessons(completed: (course: string, order: number) => boolean = () => false): TrailFacts['lessons'] {
  return [...Object.values(FIRST_STEPS), ...Object.values(FUNDAMENTALS)].map((ref) => ({
    ...ref,
    id: `${ref.course === FIRST_STEPS_SLUG ? 'pp' : 'fu'}${ref.order}`,
    completed: completed(ref.course, ref.order),
  }))
}

const facts = (over: Partial<TrailFacts> = {}): TrailFacts => ({ ...emptyTrailFacts(), lessons: lessons(), ...over })

describe('BEGINNER_TRAIL (the static definition)', () => {
  it('has the five phases of the report, from the rules to closing the door', () => {
    expect(BEGINNER_TRAIL.map((p) => p.key)).toEqual(['rules', 'no-blunders', 'first-strike', 'opening-traps', 'close-door'])
  })

  it('gives every phase 3 to 8 steps, each key unique', () => {
    const keys = BEGINNER_TRAIL.flatMap((p) => p.steps.map((s) => s.key))
    expect(new Set(keys).size).toBe(keys.length)
    for (const phase of BEGINNER_TRAIL) {
      expect(phase.steps.length).toBeGreaterThanOrEqual(3)
      expect(phase.steps.length).toBeLessThanOrEqual(8)
    }
  })

  it('points only at the two tutorial courses, inside their real lesson range', () => {
    expect(TRAIL_COURSES).toEqual([FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG])
    for (const step of BEGINNER_TRAIL.flatMap((p) => p.steps)) {
      if (step.check.kind !== 'lessons') continue
      for (const ref of step.check.lessons) {
        expect(TRAIL_COURSES).toContain(ref.course)
        expect(ref.order).toBeGreaterThanOrEqual(1)
        expect(ref.order).toBeLessThanOrEqual(ref.course === FIRST_STEPS_SLUG ? 10 : 20)
      }
    }
  })

  it('uses only puzzle themes the training already offers', () => {
    for (const theme of TRAIL_PUZZLE_THEMES) expect(PUZZLE_THEMES).toContain(theme)
  })

  it('names the rating a student usually has on leaving each phase, never a promise of time', () => {
    expect(BEGINNER_TRAIL.map((p) => p.rating)).toEqual([null, { from: 400, to: 600 }, { from: 600, to: 800 }, { from: 800, to: 1000 }, { from: 1000, to: 1000 }])
  })
})

// A beginner's teacher reading the order (the Steps method): nothing advanced comes early.
describe('BEGINNER_TRAIL order', () => {
  const steps = BEGINNER_TRAIL.flatMap((phase, index) => phase.steps.map((step) => ({ ...step, phase: index })))

  it('keeps phase 0 to the rules and the moves: no puzzle, no drill, no win to chase', () => {
    for (const step of BEGINNER_TRAIL[0].steps) expect(['lessons', 'coordinates', 'bot-game']).toContain(step.check.kind)
  })

  // The first minute is a win (a pawn moved), not a lesson on coordinates: reading the squares
  // comes right after, on the squares the student just saw, before any other piece.
  it('opens with the pawn, then reading the squares, before any other piece lesson', () => {
    const rules = BEGINNER_TRAIL[0].steps
    expect(rules[0]).toMatchObject({ key: 'first-piece', check: { kind: 'lessons', lessons: [FIRST_STEPS.pawn] } })
    expect(rules[1]).toMatchObject({ key: 'read-board', check: { kind: 'coordinates', target: 1 } })
    const laterLessons = rules.slice(2).flatMap((s) => (s.check.kind === 'lessons' ? s.check.lessons : []))
    expect(laterLessons).not.toContain(FIRST_STEPS.pawn)
    expect(laterLessons[0]).toBe(FIRST_STEPS.rook)
  })

  it('keeps reading the squares short: a minute or two, never a gate', () => {
    const step = BEGINNER_TRAIL[0].steps.find((s) => s.key === 'read-board')
    expect(step?.minutes).toBeLessThanOrEqual(3)
  })

  it('still asks for every lesson of "Primeiros passos", each once', () => {
    const orders = BEGINNER_TRAIL.flatMap((p) => p.steps).flatMap((s) => (s.check.kind === 'lessons' ? s.check.lessons : [])).filter((l) => l.course === FIRST_STEPS_SLUG).map((l) => l.order)
    expect([...orders].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('brings the first puzzle only after every piece moves and mate is taught', () => {
    const firstPuzzle = steps.findIndex((s) => s.check.kind === 'puzzles')
    const rulesDone = steps.findIndex((s) => s.key === 'check-and-mate')
    expect(firstPuzzle).toBeGreaterThan(rulesDone)
  })

  it('meets the bots from the weakest to the strongest', () => {
    const levels = steps.flatMap((s) => (s.check.kind === 'bot-game' || s.check.kind === 'bot-win' ? [botLevelRating(s.check.level) ?? 0] : []))
    expect(levels).toEqual([...levels].sort((a, b) => a - b))
  })

  it('leaves the opening course to the end, right before the last game', () => {
    expect(steps.slice(-3).map((s) => s.key)).toEqual(['study-opening', 'opening-course', 'beat-elisa'])
  })
})

describe('botLevelRating', () => {
  it('reads the rating of a level key and rejects anything else', () => {
    expect(botLevelRating('l400')).toBe(400)
    expect(botLevelRating('l1000')).toBe(1000)
    expect(botLevelRating(null)).toBeNull()
    expect(botLevelRating('sf1500')).toBeNull()
  })
})

describe('beginnerTrailProgress', () => {
  it('starts a newcomer on the first lesson of the rules, nothing done', () => {
    const trail = beginnerTrailProgress(facts())
    expect(trail.started).toBe(false)
    expect(trail.doneSteps).toBe(0)
    expect(trail.totalSteps).toBe(BEGINNER_TRAIL.flatMap((p) => p.steps).length)
    expect(trail.next).toEqual({ phase: 'rules', step: 'first-piece', to: { kind: 'lesson', lessonId: 'pp1' } })
    expect(trail.phases.map((p) => p.state)).toEqual(['open', 'ahead', 'ahead', 'ahead', 'ahead'])
  })

  it('sends the student to read the squares once the pawn lesson is done, then on to the rook', () => {
    const pawnDone = facts({ lessons: lessons((c, o) => c === FIRST_STEPS_SLUG && o === 1) })
    const trail = beginnerTrailProgress(pawnDone)
    expect(trail.next).toEqual({ phase: 'rules', step: 'read-board', to: { kind: 'coordinates' } })
    expect(trail.phases[0].steps[1]).toMatchObject({ key: 'read-board', done: false, current: 0, target: 1 })

    const read = beginnerTrailProgress({ ...pawnDone, coordinateRounds: 1 })
    expect(read.phases[0].steps[1]).toMatchObject({ done: true, current: 1 })
    expect(read.next).toEqual({ phase: 'rules', step: 'pieces-lines', to: { kind: 'lesson', lessonId: 'pp2' } })
  })

  it('counts a round of the squares as starting the trail', () => {
    expect(beginnerTrailProgress(facts({ coordinateRounds: 1 })).started).toBe(true)
  })

  it('marks a lesson step done only when all its lessons are done, and points at the first missing one', () => {
    const half = beginnerTrailProgress(facts({ lessons: lessons((c, o) => c === FIRST_STEPS_SLUG && o === 3) }))
    expect(half.started).toBe(true)
    expect(half.doneSteps).toBe(0)
    const step = half.phases[0].steps[2]
    expect(step).toMatchObject({ key: 'pieces-lines', done: false, current: 1, target: 3, to: { kind: 'lesson', lessonId: 'pp2' } })

    const all = beginnerTrailProgress(facts({ lessons: lessons((c, o) => c === FIRST_STEPS_SLUG && o <= 4), coordinateRounds: 1 }))
    expect(all.phases[0].steps[2]).toMatchObject({ done: true, current: 3, target: 3, to: { kind: 'lesson', lessonId: 'pp2' } })
    expect(all.next).toEqual({ phase: 'rules', step: 'pieces-jumps', to: { kind: 'lesson', lessonId: 'pp5' } })
  })

  describe('when the courses change under the trail', () => {
    const moved = (over: (l: TrailFacts['lessons'][number]) => object) => lessons().map((l) => ({ ...l, ...over(l) }))

    it('keeps every step on its lesson when a course is put in another order', () => {
      const shuffled = moved((l) => ({ order: 21 - l.order }))
      const targets = (list: TrailFacts['lessons']) => beginnerTrailProgress(facts({ lessons: list })).phases.flatMap((p) => p.steps.map((s) => s.to))
      expect(targets(shuffled)).toEqual(targets(lessons()))
    })

    it('stops asking for a lesson that left its course, and for a step that has no other', () => {
      const left = [FIRST_STEPS.enPassant.key, FIRST_STEPS.pawn.key]
      const trail = beginnerTrailProgress(facts({ lessons: lessons((c, o) => c === FIRST_STEPS_SLUG && (o === 7 || o === 9)).filter((l) => !left.includes(l.key)) }))
      expect(trail.phases[0].steps.find((s) => s.key === 'special-moves')).toMatchObject({ done: true, current: 2, target: 2 })
      expect(trail.phases[0].steps.map((s) => s.key)).not.toContain('first-piece')
      expect(trail.next?.step).toBe('read-board')
    })

    it('finds the lessons by number in a course imported without keys', () => {
      const trail = beginnerTrailProgress(facts({ lessons: moved((l) => ({ key: `local-${l.id}` })) }))
      expect(trail.next).toMatchObject({ step: 'first-piece', to: { lessonId: 'pp1' } })
      expect(trail.totalSteps).toBe(BEGINNER_TRAIL.flatMap((p) => p.steps).length)
    })
  })

  it('never marks a step done whose course is missing from the library, and sends it to the library', () => {
    const trail = beginnerTrailProgress(facts({ lessons: [] }))
    expect(trail.phases[0].steps[0]).toMatchObject({ done: false, current: 0, target: 1, to: { kind: 'lesson', lessonId: null } })
  })

  describe('a block of puzzles', () => {
    const block = (answers: string, solvedBefore = 0) =>
      beginnerTrailProgress(facts({ answersByTheme: { mateIn1: [...answers].map((a) => a === '+') }, solvedBefore: { mateIn1: solvedBefore } })).phases[1].steps.find((s) => s.key === 'mate-in-one')

    it.each([
      ['ten of the last twelve', '+++++-+-++++', true, 10],
      ['ten in a row, before a full block', '++++++++++', true, 10],
      ['nine of twelve', '+++-++-++-++', false, 9],
      ['twelve right spread over forty-eight misses', '-+---'.repeat(12), false, 2],
      ['a block passed long ago, then a bad day', '+'.repeat(10) + '-'.repeat(20), true, 10],
      ['no answer yet', '', false, 0],
    ])('%s', (_, answers, done, current) => {
      expect(block(answers)).toMatchObject({ done, current, target: 10, to: { kind: 'puzzles', theme: 'mateIn1' } })
    })

    it('keeps the step of who solved twelve under the old rule', () => {
      expect(block('-+---'.repeat(12), 12)).toMatchObject({ done: true, current: 10 })
      expect(block('-+---'.repeat(12), 11)).toMatchObject({ done: false })
    })
  })

  describe('one answer, one step', () => {
    const after = new Date(TRAIL_BLOCK_SINCE.getTime() + 60_000)
    const before = new Date(TRAIL_BLOCK_SINCE.getTime() - 60_000)
    const answer = (tags: string[], theme: string | null = null, extra: Partial<RecordedPuzzleAnswer> = {}): RecordedPuzzleAnswer => ({ puzzleId: 'p', right: true, at: after, theme, tags, ...extra })
    const counted = (...answers: RecordedPuzzleAnswer[]) => trailPuzzleFacts(answers).answersByTheme

    it('counts the theme the student chose, whatever else the puzzle is tagged with', () => {
      expect(counted(answer(['hangingPiece', 'fork', 'pin', 'middlegame'], 'fork'))).toEqual({ fork: [true] })
    })

    it('counts the first theme of the trail when none was chosen', () => {
      expect(counted(answer(['pin', 'fork', 'short']))).toEqual({ fork: [true] })
      expect(counted(answer(['endgame', 'short']))).toEqual({})
    })

    it('counts nowhere a theme that is no step, or that the puzzle does not have', () => {
      expect(counted(answer(['promotion', 'fork'], 'promotion'))).toEqual({})
      expect(counted(answer(['fork'], 'pin'))).toEqual({})
    })

    it('never counts a mate as a hanging piece', () => {
      expect(counted(answer(['hangingPiece', 'mate', 'mateIn1'], 'hangingPiece'))).toEqual({})
      expect(counted(answer(['hangingPiece', 'mate', 'mateIn1']))).toEqual({ mateIn1: [true] })
    })

    it('keeps the old count for the answers given before', () => {
      const facts = trailPuzzleFacts([answer(['hangingPiece', 'mate', 'mateIn1'], null, { at: before })])
      expect(facts.answersByTheme).toMatchObject({ hangingPiece: [true], mateIn1: [true] })
      expect(facts.solvedBefore).toMatchObject({ hangingPiece: 1, mateIn1: 1 })
      expect(trailPuzzleFacts([answer(['fork'], 'fork')]).solvedBefore).toEqual({})
    })

    it('takes the first answer to each puzzle only', () => {
      expect(counted(answer(['fork'], 'fork', { right: false }), answer(['fork'], 'fork'), answer(['fork'], 'fork', { puzzleId: 'q' }))).toEqual({ fork: [false, true] })
    })
  })

  describe('the student as a pawn', () => {
    const rules = { lessons: lessons((c, o) => c === FIRST_STEPS_SLUG || o === 3), botGames: [{ level: 'l400', won: true }] }

    it('leaves home with the first lesson and reaches the 4th rank with the rules', () => {
      expect(beginnerTrailProgress(facts()).pawn).toBe(2)
      expect(beginnerTrailProgress(facts({ lessons: lessons((c, o) => c === FIRST_STEPS_SLUG && o === 1) })).pawn).toBe(3)
      expect(beginnerTrailProgress(facts({ ...rules, coordinateRounds: 1 })).pawn).toBe(4)
      expect(beginnerTrailProgress(facts(), BEGINNER_TRAIL, { skipRules: true }).pawn).toBe(4)
    })

    it('does not go back for a step added to a phase already closed', () => {
      const trail = beginnerTrailProgress(facts(rules))
      expect(trail.next?.step).toBe('read-board')
      expect(trail.pawn).toBe(4)
    })
  })

  it('counts a finished game against the weakest bot, won or not, as the first game', () => {
    const trail = beginnerTrailProgress(facts({ botGames: [{ level: 'l400', won: false }] }))
    expect(trail.phases[0].steps.find((s) => s.key === 'first-game')).toMatchObject({ done: true, to: { kind: 'bot', level: 'l300' } })
  })

  it('counts a win against a stronger bot for a weaker one, never the other way around', () => {
    const strong = beginnerTrailProgress(facts({ botGames: [{ level: 'l800', won: true }] }))
    expect(strong.phases[2].steps.find((s) => s.key === 'beat-clara')).toMatchObject({ done: true, current: 1 })
    const weak = beginnerTrailProgress(facts({ botGames: [{ level: 'l400', won: true }] }))
    expect(weak.phases[2].steps.find((s) => s.key === 'beat-clara')).toMatchObject({ done: false, current: 0 })
    expect(weak.phases[1].steps.find((s) => s.key === 'beat-bento')).toMatchObject({ done: false, current: 1, target: 3 })
  })

  it('is linear: the phase after the current one waits as "next up" even when most of this one is done', () => {
    // Phase 0 has 7 steps: 5 done is the majority, and still the next phase is not opened ahead of time.
    const three = beginnerTrailProgress(facts({ lessons: lessons((c, o) => (c === FIRST_STEPS_SLUG && o <= 9)), coordinateRounds: 1 }))
    expect(three.phases[0].doneSteps).toBe(5)
    expect(three.phases.map((p) => p.state)).toEqual(['open', 'ahead', 'ahead', 'ahead', 'ahead'])
    expect(three.next?.step).toBe('check-and-mate')
  })

  it('opens a phase where the student already did something, even out of order (someone who knows how to play)', () => {
    const trail = beginnerTrailProgress(facts({ answersByTheme: { skewer: Array(12).fill(true) } }))
    expect(trail.phases[4].state).toBe('open')
    expect(trail.next?.phase).toBe('rules')
  })

  it('marks a phase done when every step is done, and has no next step at the end', () => {
    const everything = beginnerTrailProgress({
      lessons: lessons(() => true),
      answersByTheme: Object.fromEntries(TRAIL_PUZZLE_THEMES.map((t) => [t, Array(12).fill(true)])),
      solvedBefore: {},
      safetySolved: 100,
      coordinateRounds: 1,
      botGames: [1, 2, 3].map(() => ({ level: 'l1000', won: true })),
      openingLessonsDone: 5,
      mistakesSolved: 10,
    })
    expect(everything.phases.every((p) => p.state === 'done')).toBe(true)
    expect(everything.doneSteps).toBe(everything.totalSteps)
    expect(everything.next).toBeNull()
  })

  it('counts the safety drill, the lessons of an opening course and the own mistakes', () => {
    const trail = beginnerTrailProgress(facts({ safetySolved: 12, openingLessonsDone: 3, mistakesSolved: 4 }))
    const all = trail.phases.flatMap((p) => p.steps)
    expect(all.find((s) => s.key === 'safety-check')).toMatchObject({ done: true, to: { kind: 'safety' } })
    expect(all.find((s) => s.key === 'safety-habit')).toMatchObject({ done: false, current: 12, target: 36 })
    expect(all.find((s) => s.key === 'opening-course')).toMatchObject({ done: true, to: { kind: 'library' } })
    expect(all.find((s) => s.key === 'own-mistakes')).toMatchObject({ done: false, current: 4, target: 10, to: { kind: 'mistakes' } })
  })
})

describe('the own-mistakes step without games elsewhere', () => {
  const step = (over: Partial<TrailFacts>) =>
    beginnerTrailProgress(facts(over)).phases.flatMap((p) => p.steps).find((s) => s.key === 'own-mistakes')

  it('closes with three games of the app reviewed', () => {
    expect(step({ gamesReviewed: 1 })).toMatchObject({ done: false, current: 1, target: 3, counts: 'reviews' })
    expect(step({ gamesReviewed: 5 })).toMatchObject({ done: true, current: 3, target: 3 })
  })

  it('counts the cards once there is one, and never opens again', () => {
    expect(step({ gamesReviewed: 2, mistakesSolved: 1 })).toMatchObject({ done: false, current: 1, target: 10 })
    expect(step({ gamesReviewed: 3, mistakesSolved: 1 })).toMatchObject({ done: true })
    expect(step({ mistakesSolved: 10 })).toMatchObject({ done: true, target: 10 })
  })
})

describe('trailBotGame (which games against a bot the trail counts)', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  // Back-rank mate in one: what "Play from here" on a lesson, "Redo from this move" or
  // /play?fen=... hand the student. Ra8# is one move: never a game.
  const CORRIDOR = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'
  const full = { startFen: START, moveCount: 21, player: 'white', level: 'l600', ending: 'checkmate' as const, studentMoves: 11, hints: 0, undos: 0, evalShown: false }

  it('counts a full game from the starting position, won or lost', () => {
    expect(trailBotGame(full)).toEqual({ level: 'l600', won: true })
    expect(trailBotGame({ ...full, player: 'black', studentMoves: 10 })).toEqual({ level: 'l600', won: false })
    expect(trailBotGame({ ...full, ending: 'draw' })).toEqual({ level: 'l600', won: false })
  })

  it('counts a win with help as a game played, not as a bot beaten', () => {
    expect(trailBotGame({ ...full, hints: 1 })).toEqual({ level: 'l600', won: false })
    expect(trailBotGame({ ...full, undos: 2 })).toEqual({ level: 'l600', won: false })
    expect(trailBotGame({ ...full, evalShown: true })).toEqual({ level: 'l600', won: false })
    // One move taken back forgives a slip of the mouse.
    expect(trailBotGame({ ...full, undos: 1 })).toEqual({ level: 'l600', won: true })
  })

  it('keeps the wins stored before the help was counted', () => {
    expect(trailBotGame({ ...full, hints: null, undos: null, evalShown: null })).toEqual({ level: 'l600', won: true })
  })

  it('never counts a mate in one from a set-up position (the corridor mate, a1a8)', () => {
    const corridor = { startFen: CORRIDOR, moveCount: 1, player: 'white', level: 'l600', ending: 'checkmate' as const, studentMoves: 1, hints: 0, undos: 0, evalShown: false }
    expect(trailBotGame(corridor)).toBeNull()
    const trail = beginnerTrailProgress(facts({ botGames: [corridor].flatMap((g) => trailBotGame(g) ?? []) }))
    const steps = trail.phases.flatMap((p) => p.steps)
    expect(steps.find((s) => s.key === 'first-game')).toMatchObject({ done: false })
    expect(steps.find((s) => s.key === 'beat-clara')).toMatchObject({ done: false })
  })

  it('never counts a long game that began away from the starting position', () => {
    expect(trailBotGame({ ...full, startFen: CORRIDOR })).toBeNull()
  })

  it('counts a win where the bot gave pieces away as the first game, not as a bot beaten', () => {
    const odds = { ...full, level: 'l300', startFen: ODDS_STARTS.firstWin, moveCount: 15, studentMoves: 8 }
    expect(trailBotGame(odds)).toEqual({ level: 'l400', won: true, odds: true })
    expect(trailBotGame({ ...odds, hints: 3 })).toEqual({ level: 'l400', won: false, odds: true })
    // One more try at the same step.
    expect(trailBotGame({ ...odds, moveCount: 60, studentMoves: 30 })).toBeNull()
    expect(trailBotGame({ ...odds, ending: 'draw', studentMoves: 40 })).toBeNull()

    const steps = beginnerTrailProgress(facts({ botGames: [{ level: 'l400', won: true, odds: true }] })).phases.flatMap((p) => p.steps)
    expect(steps.find((s) => s.key === 'first-game')).toMatchObject({ done: true })
    expect(steps.filter((s) => s.to.kind === 'bot' && s.key !== 'first-game' && s.done)).toEqual([])
  })

  it('takes a game against the light Bento with all his pieces as a game against Bento', () => {
    expect(trailBotGame({ ...full, level: 'l300' })).toEqual({ level: 'l400', won: true })
  })

  it('counts a mate the student gave from the start, in however few moves', () => {
    expect(trailBotGame({ ...full, moveCount: 7, studentMoves: 4 })).toEqual({ level: 'l600', won: true })
    expect(trailBotGame({ ...full, moveCount: 17, studentMoves: 9 })).toEqual({ level: 'l600', won: true })
    expect(trailBotGame({ ...full, moveCount: 7, studentMoves: 4, hints: 1 })).toEqual({ level: 'l600', won: false })
  })

  it('never counts a resign on move 0, a short game the student did not win or one still going on', () => {
    expect(trailBotGame({ ...full, moveCount: 0, ending: 'resigned', studentMoves: 0 })).toBeNull()
    expect(trailBotGame({ ...full, moveCount: 7, studentMoves: 4, player: 'black' })).toBeNull()
    expect(trailBotGame({ ...full, moveCount: 18, studentMoves: 9, ending: 'stalemate' })).toBeNull()
    expect(trailBotGame({ ...full, ending: 'ongoing' })).toBeNull()
  })
})

describe('beginnerTrailProgress started (whether the dashboard shows the trail card)', () => {
  it('starts with progress in the first two phases only', () => {
    expect(beginnerTrailProgress(facts({ answersByTheme: { mateIn1: [true] } })).started).toBe(true)
    expect(beginnerTrailProgress(facts({ botGames: [{ level: 'l400', won: false }] })).started).toBe(true)
  })

  it('does not start for someone who already plays: a fork puzzle, a skewer, an own mistake', () => {
    expect(beginnerTrailProgress(facts({ answersByTheme: { fork: [true, true, true], skewer: [true, true] } })).started).toBe(false)
    expect(beginnerTrailProgress(facts({ mistakesSolved: 4 })).started).toBe(false)
    // A lesson of an opening course counts in phase 3, not here.
    expect(beginnerTrailProgress(facts({ openingLessonsDone: 1 })).started).toBe(false)
  })

  it('does not start for someone studying an opening course with nothing of the rules done', () => {
    expect(beginnerTrailProgress(facts({ openingLessonsDone: 2, answersByTheme: { mateIn1: [true, true] }, safetySolved: 3 })).started).toBe(false)
  })

  it('starts for someone studying an opening course who also began the rules', () => {
    const trail = beginnerTrailProgress(facts({ openingLessonsDone: 2, lessons: lessons((c, o) => c === FIRST_STEPS_SLUG && o === 1) }))
    expect(trail.started).toBe(true)
    expect(trail).toMatchObject({ studiesOpenings: true, next: { phase: 'rules' } })
  })
})

describe('beginnerTrailProgress with the rules skipped ("I already know how the pieces move")', () => {
  it('starts the way on at phase 1, the rules left open to anyone who wants them', () => {
    const trail = beginnerTrailProgress(facts(), BEGINNER_TRAIL, { skipRules: true })
    expect(trail.next).toEqual({ phase: 'no-blunders', step: 'piece-values', to: { kind: 'lesson', lessonId: 'fu1' } })
    expect(trail.phases[0].steps[0]).toMatchObject({ done: false, to: { kind: 'lesson', lessonId: 'pp1' } })
  })

  it('never offers "The pawn" to someone who studies an opening and never touched the rules', () => {
    const trail = beginnerTrailProgress(facts({ openingLessonsDone: 1 }))
    expect(trail).toMatchObject({ studiesOpenings: true, pawn: 4, next: { phase: 'no-blunders' } })
  })

  it('starts past them too with the answer kept in the account', () => {
    expect(beginnerTrailProgress(facts(), BEGINNER_TRAIL, { knowsMoves: 'library' })).toMatchObject({ knowsMoves: 'library', pawn: 4, next: { phase: 'no-blunders' } })
  })

  it('still walks in order from there, never jumping inside the trail', () => {
    const trail = beginnerTrailProgress(facts({ answersByTheme: { mateIn1: Array(12).fill(true) } }), BEGINNER_TRAIL, { skipRules: true })
    expect(trail.next?.step).toBe('piece-values')
  })
})

describe('trailAdvance (what one action changed on the trail)', () => {
  const ruleLessons = (upTo: number) => lessons((course, order) => course === FIRST_STEPS_SLUG && order <= upTo)

  it('names the next step to take after the action, read from the trail after it', () => {
    const before = beginnerTrailProgress(facts({ lessons: ruleLessons(0) }))
    const after = beginnerTrailProgress(facts({ lessons: ruleLessons(1) }))
    const advance = trailAdvance(before, after)
    // The pawn done: the next step is reading the squares.
    expect(advance.next).toEqual({ phase: 'rules', step: 'read-board', to: { kind: 'coordinates' } })
    expect(advance.doneSteps).toEqual(['first-piece'])
    expect(advance.closedPhase).toBeNull()
  })

  it('lists the step the action finished and moves on to the following one', () => {
    const before = beginnerTrailProgress(facts({ lessons: ruleLessons(3), coordinateRounds: 1 }))
    const after = beginnerTrailProgress(facts({ lessons: ruleLessons(4), coordinateRounds: 1 }))
    const advance = trailAdvance(before, after)
    expect(advance.doneSteps).toEqual(['pieces-lines'])
    expect(advance.next?.step).toBe('pieces-jumps')
    expect(advance.closedPhase).toBeNull()
  })

  it('tells the phase that closed with this action, and only then', () => {
    const allRules = lessons((course, order) => course === FIRST_STEPS_SLUG || (course === FUNDAMENTALS_SLUG && order === 3))
    const before = beginnerTrailProgress(facts({ lessons: allRules, coordinateRounds: 1 }))
    const after = beginnerTrailProgress(facts({ lessons: allRules, coordinateRounds: 1, botGames: [{ level: 'l400', won: false }] }))
    const advance = trailAdvance(before, after)
    expect(advance.doneSteps).toEqual(['first-game'])
    expect(advance.closedPhase).toBe('rules')
    expect(advance.next).toMatchObject({ phase: 'no-blunders', step: 'piece-values' })
    // Read again later, nothing new closes: the celebration is shown once.
    expect(trailAdvance(after, after).closedPhase).toBeNull()
  })

  // The student opened a step further on from the trail page while an earlier one was pending.
  describe('after a step further on (an earlier one still pending)', () => {
    const done = (...ids: string[]) => lessons((course, order) => ids.includes(`${course === FIRST_STEPS_SLUG ? 'pp' : 'fu'}${order}`))

    it('stays on the step it worked on while that step is not done, at its next lesson', () => {
      const before = beginnerTrailProgress(facts({ lessons: done('pp1', 'pp2') }))
      const after = beginnerTrailProgress(facts({ lessons: done('pp1', 'pp2', 'pp7') }))
      expect(trailAdvance(before, after).next).toEqual({ phase: 'rules', step: 'special-moves', to: { kind: 'lesson', lessonId: 'pp8' } })
    })

    it('goes on to the first pending step after it, never back to the earlier one', () => {
      const before = beginnerTrailProgress(facts({ lessons: done('pp1', 'pp2', 'pp5', 'pp6') }))
      const after = beginnerTrailProgress(facts({ lessons: done('pp1', 'pp2', 'pp5', 'pp6', 'pp7', 'pp8', 'pp9') }))
      const advance = trailAdvance(before, after)
      expect(advance.doneSteps).toEqual(['special-moves'])
      expect(advance.next).toEqual({ phase: 'rules', step: 'check-and-mate', to: { kind: 'lesson', lessonId: 'pp10' } })
    })

    it('crosses into the next phase when the step was the last pending one of its phase', () => {
      const rulesButLines = lessons((course, order) => (course === FIRST_STEPS_SLUG && order > 4) || (course === FUNDAMENTALS_SLUG && order === 3))
      const before = beginnerTrailProgress(facts({ lessons: rulesButLines }))
      const after = beginnerTrailProgress(facts({ lessons: rulesButLines, botGames: [{ level: 'l400', won: false }] }))
      expect(trailAdvance(before, after).next).toMatchObject({ phase: 'no-blunders', step: 'piece-values' })
    })

    it('goes back to the first pending step only when none is left after it', () => {
      const trail = [
        { key: 'rules' as const, rating: null, steps: [FIRST_STEPS.pawn, FIRST_STEPS.rook, FIRST_STEPS.bishop].map((ref) => ({ key: `s${ref.order}`, minutes: 1, check: { kind: 'lessons' as const, lessons: [ref] } })) },
      ]
      const before = beginnerTrailProgress(facts({ lessons: done('pp2') }), trail)
      const after = beginnerTrailProgress(facts({ lessons: done('pp2', 'pp3') }), trail)
      expect(trailAdvance(before, after).next).toMatchObject({ step: 's1', to: { kind: 'lesson', lessonId: 'pp1' } })
    })
  })

  it('keeps the trail\'s own next step when the action moved nothing (a lesson replayed)', () => {
    const trail = beginnerTrailProgress(facts({ lessons: lessons((course, order) => course === FIRST_STEPS_SLUG && (order === 1 || (order >= 7 && order <= 9))), coordinateRounds: 1 }))
    expect(trailAdvance(trail, trail).next?.step).toBe('pieces-lines')
  })

  // A student who closed the rules before "reading the squares" existed sees phase 0 open again;
  // doing the new step closes it once more, and that is no new milestone.
  it('does not celebrate again a phase reopened by a step added later', () => {
    const allRules = lessons((course, order) => course === FIRST_STEPS_SLUG || (course === FUNDAMENTALS_SLUG && order === 3))
    const firstGame = [{ level: 'l400', won: false }]
    const before = beginnerTrailProgress(facts({ lessons: allRules, botGames: firstGame }))
    expect(before.phases[0].state).not.toBe('done')
    const after = beginnerTrailProgress(facts({ lessons: allRules, botGames: firstGame, coordinateRounds: 1 }))
    expect(after.phases[0].state).toBe('done')
    const advance = trailAdvance(before, after)
    expect(advance.doneSteps).toEqual(['read-board'])
    expect(advance.closedPhase).toBeNull()
  })

  it('still celebrates a phase whose last step done is an original one, the added step done before', () => {
    const allRules = lessons((course, order) => course === FIRST_STEPS_SLUG || (course === FUNDAMENTALS_SLUG && order === 3))
    const before = beginnerTrailProgress(facts({ lessons: allRules, coordinateRounds: 1 }))
    const after = beginnerTrailProgress(facts({ lessons: allRules, coordinateRounds: 1, botGames: [{ level: 'l400', won: false }] }))
    expect(trailAdvance(before, after).closedPhase).toBe('rules')
  })

  it('has no next step once the trail is complete', () => {
    const before = beginnerTrailProgress(facts())
    const done = { ...before, next: null }
    expect(trailAdvance(before, done).next).toBeNull()
  })
})

describe('trailNextFrom (the way on from a step, read before the trail is read again)', () => {
  const doneLessons = (ids: string[]) => lessons((course, order) => ids.includes(`${course === FIRST_STEPS_SLUG ? 'pp' : 'fu'}${order}`))

  it('goes to the first pending step from that step on, never back while one is left ahead', () => {
    const trail = beginnerTrailProgress(facts({ lessons: doneLessons(['pp1', 'pp2', 'pp7', 'pp8', 'pp9']) }))
    expect(trailNextFrom(trail, 'special-moves')).toMatchObject({ step: 'check-and-mate' })
    expect(trailNextFrom(trail, 'pieces-jumps')).toMatchObject({ step: 'pieces-jumps', to: { kind: 'lesson', lessonId: 'pp5' } })
  })

  it('keeps the trail\'s own next step for an unknown step or none', () => {
    const trail = beginnerTrailProgress(facts({ lessons: doneLessons(['pp7']) }))
    expect(trailNextFrom(trail, null)).toEqual(trail.next)
    expect(trailNextFrom(trail, 'no-such-step')).toEqual(trail.next)
  })
})

describe('trailStepOfLesson', () => {
  it('names the step whose button leads to the lesson, null for a lesson outside the trail', () => {
    const trail = beginnerTrailProgress(facts({ lessons: lessons((course, order) => course === FIRST_STEPS_SLUG && order <= 2) }))
    expect(trailStepOfLesson(trail, 'pp3')).toBe('pieces-lines')
    expect(trailStepOfLesson(trail, 'pp7')).toBe('special-moves')
    expect(trailStepOfLesson(trail, 'other')).toBeNull()
  })
})
