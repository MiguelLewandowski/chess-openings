import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { coachLine } from '@/lib/coach-message'
import { previousStop } from '@/lib/lesson-steps'
import { PRACTICE_DETAIL_MAX_MOVES } from '@chess-openings/domain'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// 1.e4 (player) e5 (opponent) Nf3 (player)
const LINE: ExerciseMove[] = [
  { id: 'm1', san: 'e4', fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', parentId: null, isOpponentResponse: false, coachInsights: null, visualMarkers: null },
  { id: 'm2', san: 'e5', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2', parentId: 'm1', isOpponentResponse: true, coachInsights: null, visualMarkers: null },
  { id: 'm3', san: 'Nf3', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', parentId: 'm2', isOpponentResponse: false, coachInsights: null, visualMarkers: null },
]

const store = () => useGameStore.getState()

// Plays e4 and lets the opponent answer e5, leaving the student to find Nf3.
function reachNf3() {
  store().handlePlayerMove('e2', 'e4')
  store().commitOpponentMove()
}

describe('setupExercise', () => {
  it('starts practice idle with the "your turn" prompt for a white line', () => {
    store().setupExercise(START, LINE)
    expect(store().step).toBe('recall')
    expect(store().status).toBe('idle')
    expect(store().playerColor).toBe('white')
    expect(store().comment).toEqual(coachLine.copy('yourTurn'))
  })

  it('waits and shows the blunder prompt when autoPlayFirst is set', () => {
    store().setupExercise(START, LINE, { exerciseId: 'ex', playerColor: 'white', autoPlayFirst: true })
    expect(store().status).toBe('waiting')
    expect(store().comment).toEqual(coachLine.copy('watchBlunder'))
  })

  it('plays black and lets the opponent open when the root move is its response', () => {
    store().setupExercise(START, [{ ...LINE[0], isOpponentResponse: true }])
    expect(store().playerColor).toBe('black')
    expect(store().status).toBe('thinking')
  })

  it('plays Black when the exercise starts with Black to move on the student move', () => {
    const blackToMove = 'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R b KQkq - 2 5'
    const card: ExerciseMove[] = [
      { id: 'k1', san: 'a6', fen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6', parentId: null, isOpponentResponse: false, coachInsights: null, visualMarkers: null },
    ]
    store().setupExercise(blackToMove, card)
    expect(store().playerColor).toBe('black')
  })

  it('keeps the last move explanation on completion when there is one', () => {
    const line = [{ ...LINE[0], coachInsights: { comment: 'e4 ocupa o centro.' } }]
    store().setupExercise(START, line, { exerciseId: 'card', intro: 'Como ocupamos o centro?' })
    store().handlePlayerMove('e2', 'e4')
    expect(store().status).toBe('completed')
    expect(store().comment).toEqual(coachLine.text('e4 ocupa o centro.'))
  })

  it('shows a card question instead of the first move comment, and keeps it on restart', () => {
    const commented = [{ ...LINE[0], coachInsights: { comment: 'e4 ocupa o centro.' } }, ...LINE.slice(1)]
    store().setupExercise(START, commented, { exerciseId: 'card', intro: 'Como ocupamos o centro?' })
    expect(store().comment).toEqual(coachLine.text('Como ocupamos o centro?'))

    store().handlePlayerMove('e2', 'e4')
    store().restartExercise()
    expect(store().comment).toEqual(coachLine.text('Como ocupamos o centro?'))
  })

  it('clears the counters and the recorded result on restart', () => {
    store().setupExercise(START, LINE, { exerciseId: 'ex' })
    store().handlePlayerMove('d2', 'd4')
    store().requestHint()
    store().setCompletion({ quality: 3, xpEarned: 6, intervalDays: 1, nextReview: '2026-10-01T00:00:00.000Z', pawn: null })

    store().restartExercise()
    expect(store()).toMatchObject({ mistakes: 0, pieceHints: 0, revealedMoves: 0, hintLevel: 0, completion: null })
  })
})

describe('handlePlayerMove', () => {
  beforeEach(() => store().setupExercise(START, LINE))

  it('rejects an illegal move', () => {
    expect(store().handlePlayerMove('e2', 'e5')).toBe(false)
    expect(store().status).toBe('error')
    expect(store().comment).toEqual(coachLine.copy('illegalMove'))
  })

  it('rejects a legal but off-line move and counts the mistake', () => {
    expect(store().handlePlayerMove('d2', 'd4')).toBe(false)
    expect(store().status).toBe('error')
    expect(store().mistakes).toBe(1)
    expect(store().comment).toEqual(coachLine.move('notTheory', 'd4', 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1'))
  })

  it('accepts the expected move and lets the opponent reply on its own', () => {
    expect(store().handlePlayerMove('e2', 'e4')).toBe(true)
    expect(store().currentNodeId).toBe('m1')
    expect(store().status).toBe('thinking')
  })

  // Any change here would start the wait over, and the opponent would take twice as long.
  it('changes nothing when the next move is asked for while the opponent is replying', () => {
    store().handlePlayerMove('e2', 'e4')
    const before = store()
    store().playNextMove()
    expect(store()).toBe(before)
  })

  it('completes when the correct move ends the line', () => {
    store().setupExercise(START, [LINE[0]])
    store().handlePlayerMove('e2', 'e4')
    expect(store().status).toBe('completed')
    expect(store().comment).toEqual(coachLine.copy('lessonCompleted'))
  })
})

describe('requestHint', () => {
  beforeEach(() => store().setupExercise(START, LINE))

  it('first marks the piece, then reveals the move', () => {
    store().requestHint()
    expect(store()).toMatchObject({ hintLevel: 1, pieceHints: 1, revealedMoves: 0, comment: coachLine.copy('hintPiece') })

    store().requestHint()
    // The reveal replaces the piece hint that led to it: it costs 2, not 1 + 2.
    expect(store()).toMatchObject({ hintLevel: 2, pieceHints: 0, revealedMoves: 1, comment: coachLine.move('hintMove', 'e4', LINE[0].fen) })

    store().requestHint()
    expect(store()).toMatchObject({ hintLevel: 2, pieceHints: 0, revealedMoves: 1 })
  })

  it('clears the error state so the student can try again', () => {
    store().handlePlayerMove('d2', 'd4')
    store().requestHint()
    expect(store().status).toBe('idle')
    expect(store().mistakes).toBe(1)
  })

  it('resets for the next move but keeps the run totals', () => {
    store().requestHint()
    reachNf3()
    expect(store().hintLevel).toBe(0)
    expect(store().pieceHints).toBe(1)
  })

  it('does nothing while the opponent is thinking or during the demonstration', () => {
    store().handlePlayerMove('e2', 'e4')
    store().requestHint()
    expect(store().pieceHints).toBe(0)

    store().setupExercise(START, LINE, { step: 'play' })
    store().requestHint()
    expect(store().pieceHints).toBe(0)
  })
})

describe('practice never reveals moves for free', () => {
  beforeEach(() => store().setupExercise(START, LINE))

  it('ignores playNextMove on the student turn', () => {
    store().playNextMove()
    expect(store().currentNodeId).toBeNull()
  })

  it('ignores playPreviousMove', () => {
    reachNf3()
    store().playPreviousMove()
    expect(store().currentNodeId).toBe('m2')
  })
})

describe('opponent reply', () => {
  beforeEach(() => {
    store().setupExercise(START, LINE)
    store().handlePlayerMove('e2', 'e4')
  })

  it('commits the opponent move and returns control to the player', () => {
    store().commitOpponentMove()
    expect(store().currentNodeId).toBe('m2')
    expect(store().fen).toBe(LINE[1].fen)
    expect(store().status).toBe('idle')
  })

  it('ignores commitOpponentMove outside the thinking phase', () => {
    store().commitOpponentMove()
    store().commitOpponentMove()
    expect(store().currentNodeId).toBe('m2')
  })
})

// The line along the arrow: the student plays their moves, one half-move and one sentence at a time.
describe('playing along', () => {
  const told: ExerciseMove[] = LINE.map((move) => ({ ...move, coachInsights: { comment: `sobre ${move.san}` } }))
  const along = (moves: ExerciseMove[]) => store().setupExercise(START, moves, { step: 'play' })

  it('takes the line move and waits to be read before the reply', () => {
    along(told)
    expect(store().handlePlayerMove('e2', 'e4')).toBe(true)
    expect(store()).toMatchObject({ currentNodeId: 'm1', status: 'waiting' })
    store().commitOpponentMove()
    expect(store().currentNodeId).toBe('m1')
    store().playNextMove()
    expect(store()).toMatchObject({ currentNodeId: 'm2', status: 'idle' })
  })

  it('brings the reply by itself when nothing is said of the move', () => {
    along(LINE)
    store().handlePlayerMove('e2', 'e4')
    expect(store().status).toBe('thinking')
    store().commitOpponentMove()
    expect(store()).toMatchObject({ currentNodeId: 'm2', status: 'idle' })
  })

  it('lets the opponent open a Black repertoire by itself', () => {
    along(told.map((move) => ({ ...move, isOpponentResponse: !move.isOpponentResponse })))
    expect(store()).toMatchObject({ playerColor: 'black', status: 'thinking' })
  })

  it('refuses a move off the arrow and counts nothing, however often', () => {
    along(LINE)
    expect(store().handlePlayerMove('d2', 'd4')).toBe(false)
    expect(store().handlePlayerMove('d2', 'd4')).toBe(false)
    expect(store()).toMatchObject({ currentNodeId: null, status: 'idle', mistakes: 0, missed: [], comment: coachLine.copy('followArrow') })
  })

  it('goes to the end with the button alone and counts how many moves it played in a row', () => {
    along(told)
    store().playNextMove()
    store().playNextMove()
    store().playNextMove()
    expect(store()).toMatchObject({ currentNodeId: 'm3', status: 'completed', streak: 2 })
    store().playPreviousMove()
    expect(store().streak).toBe(0)
  })

  it('goes back one half-move, to the start, or to any move already played', () => {
    along(told)
    store().playNextMove()
    store().playNextMove()
    store().playPreviousMove()
    expect(store()).toMatchObject({ currentNodeId: 'm1', status: 'waiting' })
    store().playPreviousMove()
    expect(store()).toMatchObject({ currentNodeId: null, fen: START, status: 'idle' })
    store().playNextMove()
    store().playNextMove()
    store().playNextMove()
    store().goBackTo('m2')
    expect(store()).toMatchObject({ currentNodeId: 'm2', status: 'idle' })
  })

  it('never stops going back where the reply comes by itself, which would undo the step', () => {
    const stop = (exerciseMoves: ExerciseMove[], nodeId: string | null) => previousStop({ exerciseMoves, startNodeId: null }, nodeId)
    expect(stop(LINE, 'm3')).toEqual({ nodeId: 'm2' })
    expect(stop(LINE, 'm2')).toEqual({ nodeId: null })
    expect(stop(LINE, null)).toBeNull()
    const black = told.map((move) => ({ ...move, isOpponentResponse: !move.isOpponentResponse }))
    expect(stop(black, 'm1')).toBeNull()
  })
})

describe('recording the result', () => {
  const completion = { quality: 5, xpEarned: 20, intervalDays: 6, nextReview: '2026-12-15T00:00:00.000Z', pawn: null }

  beforeEach(() => store().setupExercise(START, LINE, { exerciseId: 'ex' }))

  it('goes from saving to saved with the answer', () => {
    expect(store().completionStatus).toBe('idle')
    store().startSavingCompletion()
    expect(store().completionStatus).toBe('saving')
    store().setCompletion(completion)
    expect(store().completionStatus).toBe('saved')
    expect(store().completion).toEqual(completion)
    expect(store().completionFailure).toBeNull()
  })

  it('counts consecutive failures and remembers the last reason', () => {
    store().startSavingCompletion()
    store().failCompletion('error')
    expect(store().completionStatus).toBe('failed')
    expect(store().completionFailure).toEqual({ reason: 'error', count: 1 })

    store().startSavingCompletion()
    expect(store().completionStatus).toBe('saving')
    store().failCompletion('stale')
    expect(store().completionFailure).toEqual({ reason: 'stale', count: 2 })
  })

  it('accepts a late answer after a timeout', () => {
    store().startSavingCompletion()
    store().failCompletion('error')
    store().setCompletion(completion)
    expect(store().completionStatus).toBe('saved')
    expect(store().completionFailure).toBeNull()
  })

  it('starts clean on a new run', () => {
    store().startSavingCompletion()
    store().failCompletion('error')
    store().restartExercise()
    expect(store().completionStatus).toBe('idle')
    expect(store().completionFailure).toBeNull()
    expect(store().completion).toBeNull()
  })
})

describe('which moves slipped', () => {
  beforeEach(() => store().setupExercise(START, LINE, { exerciseId: 'ex' }))

  it('notes the number of the move and what was played instead, each time', () => {
    store().handlePlayerMove('d2', 'd4')
    reachNf3()
    store().handlePlayerMove('b1', 'c3')
    store().handlePlayerMove('b1', 'c3')
    store().handlePlayerMove('g1', 'f3')
    expect(store().missed).toEqual([{ move: 1, played: 'd4' }, { move: 2, played: 'Nc3' }, { move: 2, played: 'Nc3' }])
    expect(store().mistakes).toBe(3)
  })

  it('notes one hint per move, and the answer takes the place of the piece hint', () => {
    store().requestHint()
    reachNf3()
    store().requestHint()
    expect(store().helped).toEqual([{ move: 1, help: 'piece' }, { move: 2, help: 'piece' }])
    store().requestHint()
    store().requestHint()
    expect(store().helped).toEqual([{ move: 1, help: 'piece' }, { move: 2, help: 'answer' }])
  })

  it('stops listing at the limit the API takes, and keeps counting', () => {
    for (let i = 0; i < PRACTICE_DETAIL_MAX_MOVES + 5; i++) store().handlePlayerMove('d2', 'd4')
    expect(store().missed).toHaveLength(PRACTICE_DETAIL_MAX_MOVES)
    expect(store().mistakes).toBe(PRACTICE_DETAIL_MAX_MOVES + 5)
  })

  it('starts empty on a new run', () => {
    store().handlePlayerMove('d2', 'd4')
    store().requestHint()
    store().restartExercise()
    expect(store()).toMatchObject({ missed: [], helped: [], seconds: null })
  })
})

describe('resumeRun', () => {
  it('puts a report that never reached the server back at the end of its line, with what it cost', () => {
    store().setupExercise(START, LINE, { exerciseId: 'ex' })
    store().resumeRun({ exerciseId: 'ex', mistakes: 2, pieceHints: 1, revealedMoves: 1 })
    expect(store()).toMatchObject({ status: 'completed', currentNodeId: 'm3', fen: LINE[2].fen, mistakes: 2, pieceHints: 1, revealedMoves: 1, completionStatus: 'idle' })
    expect(store().comment).toEqual(coachLine.copy('lessonCompleted'))
  })

  const run = { exerciseId: 'ex', step: 'recall', path: ['e4', 'e5'], mistakes: 1, pieceHints: 1, revealedMoves: 0, missed: [{ move: 2, played: 'd4' }], helped: [], combo: 0, bestCombo: 1, hintLevel: 1, startedAt: 5, completion: null } as const

  it('goes back to the move the student was at, hint on the board included', () => {
    store().setupExercise(START, LINE, { exerciseId: 'ex' })
    store().resumeRun({ ...run, path: [...run.path], missed: [...run.missed], helped: [] })
    expect(store()).toMatchObject({ status: 'idle', currentNodeId: 'm2', fen: LINE[1].fen, mistakes: 1, hintLevel: 1, startedAt: 5, resumedAt: 'm2' })
  })

  it('shows a recorded end as recorded', () => {
    const completion = { quality: 4, xpEarned: 10, intervalDays: 1, nextReview: '2026-12-26T00:00:00Z', pawn: null }
    store().setupExercise(START, LINE, { exerciseId: 'ex' })
    store().resumeRun({ ...run, path: ['e4', 'e5', LINE[2].san], missed: [...run.missed], helped: [], completion })
    expect(store()).toMatchObject({ status: 'completed', completion, completionStatus: 'saved' })
  })
})

describe('a move typed on the keyboard', () => {
  // White pawn on b7; the line promotes to a knight (b8=N).
  const PROMO_FEN = 'r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1'
  const PROMO_LINE: ExerciseMove[] = [
    { id: 'p1', san: 'b8=N', fen: 'rN2k3/8/8/8/8/8/8/4K3 b - - 0 1', parentId: null, isOpponentResponse: false, coachInsights: null, visualMarkers: null },
  ]

  it('promotes to the piece typed, not always to a queen', () => {
    store().setupExercise(PROMO_FEN, PROMO_LINE)
    expect(store().handlePlayerMove('b7', 'b8', 'q')).toBe(false)
    expect(store().mistakes).toBe(1)
    expect(store().handlePlayerMove('b7', 'b8', 'n')).toBe(true)
    expect(store().status).toBe('completed')
  })

  it('still promotes to a queen when no piece is given (the board)', () => {
    store().setupExercise(PROMO_FEN, [{ ...PROMO_LINE[0], san: 'b8=Q+', fen: 'rQ2k3/8/8/8/8/8/8/4K3 b - - 0 1' }])
    expect(store().handlePlayerMove('b7', 'b8')).toBe(true)
  })
})

describe('combo', () => {
  beforeEach(() => store().setupExercise(START, LINE))

  it('counts the student moves played right in a row', () => {
    reachNf3()
    expect(store().combo).toBe(1)
    store().handlePlayerMove('g1', 'f3')
    expect(store().combo).toBe(2)
    expect(store().bestCombo).toBe(2)
  })

  it('breaks on a mistake but keeps the best run', () => {
    reachNf3()
    store().handlePlayerMove('d2', 'd4')
    expect(store().combo).toBe(0)
    expect(store().bestCombo).toBe(1)
  })

  it('does not count a move played after a hint', () => {
    reachNf3()
    store().requestHint()
    expect(store().combo).toBe(0)
    store().handlePlayerMove('g1', 'f3')
    expect(store().combo).toBe(0)
    expect(store().bestCombo).toBe(1)
  })

  it('starts again from zero on restart', () => {
    reachNf3()
    store().restartExercise()
    expect(store().combo).toBe(0)
    expect(store().bestCombo).toBe(0)
  })
})

// A step with alternatives in the middle of the practice: e4 is the book's move and goes on; d4
// also serves and is written without a continuation (as the Lucena's Rd5).
describe('practice with an alternative in the middle', () => {
  const D4 = 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq d3 0 1'
  const TREE: ExerciseMove[] = [
    { ...LINE[0], coachInsights: { comment: 'O peão do rei no centro.' } },
    { ...LINE[1], coachInsights: { comment: 'As pretas espelham. Desenvolva o cavalo.' } },
    LINE[2],
    { id: 'alt', san: 'd4', fen: D4, parentId: null, isOpponentResponse: false, coachInsights: null, visualMarkers: null },
  ]

  beforeEach(() => store().setupExercise(START, TREE, { exerciseId: 'ex' }))

  it('accepts the alternative without a mistake and carries on from the book move', () => {
    expect(store().handlePlayerMove('d2', 'd4')).toBe(true)
    expect(store().currentNodeId).toBe('m1')
    expect(store().fen).toBe(LINE[0].fen)
    expect(store().status).toBe('thinking')
    expect(store().mistakes).toBe(0)
    expect(store().combo).toBe(1)
    expect(store().moveComments).toEqual([coachLine.move('alsoGood', 'e4', LINE[0].fen), coachLine.text('O peão do rei no centro.')])
  })

  it('keeps the notice and the book comment after the opponent answers the book move', () => {
    store().handlePlayerMove('d2', 'd4')
    store().commitOpponentMove()
    expect(store().currentNodeId).toBe('m2')
    expect(store().status).toBe('idle')
    expect(store().moveComments).toEqual([coachLine.move('alsoGood', 'e4', LINE[0].fen), coachLine.text('O peão do rei no centro.')])
    expect(store().comment).toEqual(coachLine.text('As pretas espelham. Desenvolva o cavalo.'))
  })

  it('keeps only the notice when the book move has no comment', () => {
    store().setupExercise(START, [LINE[0], ...TREE.slice(1)], { exerciseId: 'ex' })
    store().handlePlayerMove('d2', 'd4')
    store().commitOpponentMove()
    expect(store().moveComments).toEqual([coachLine.move('alsoGood', 'e4', LINE[0].fen)])
  })
})

// The opening courses list the moves as good as the book's on the book's own move.
describe('practice where another move is as good', () => {
  const TREE: ExerciseMove[] = [{ ...LINE[0], alternatives: { also: [{ san: 'd4', share: 0.3 }], miss: [] } }, ...LINE.slice(1)]

  beforeEach(() => store().setupExercise(START, TREE, { exerciseId: 'ex' }))

  it('does not count a mistake and keeps asking for the book move', () => {
    expect(store().handlePlayerMove('d2', 'd4')).toBe(false)
    expect(store().fen).toBe(START)
    expect(store().currentNodeId).toBeNull()
    expect(store().status).toBe('idle')
    expect(store().mistakes).toBe(0)
    expect(store().missed).toEqual([])
    expect(store().comment).toMatchObject({ kind: 'move', key: 'alsoServes', san: 'd4' })

    expect(store().handlePlayerMove('e2', 'e4')).toBe(true)
    expect(store().combo).toBe(1)
  })

  it('does not break the combo, and a move that is not on the list is still a mistake', () => {
    store().setupExercise(START, [LINE[0], LINE[1], { ...LINE[2], alternatives: { also: [{ san: 'Nc3', share: 0.1 }], miss: [] } }], { exerciseId: 'ex' })
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
    store().handlePlayerMove('b1', 'c3')
    expect(store().combo).toBe(1)
    store().handlePlayerMove('a2', 'a3')
    expect(store().mistakes).toBe(1)
    expect(store().combo).toBe(0)
  })
})

// The coach's words on the student's move stay on the screen above the opponent's reply.
describe('the comment on the student move', () => {
  const COMMENTED: ExerciseMove[] = [
    { ...LINE[0], coachInsights: { comment: 'O peão do rei no centro.' } },
    { ...LINE[1], coachInsights: { comment: 'As pretas espelham. Desenvolva o cavalo.' } },
    { ...LINE[2], coachInsights: { comment: 'O cavalo ataca e5. É afogamento?' } },
  ]

  beforeEach(() => store().setupExercise(START, COMMENTED, { exerciseId: 'ex' }))

  it('keeps the move comment when the opponent replies with its own', () => {
    store().handlePlayerMove('e2', 'e4')
    expect(store().moveComments).toEqual([coachLine.text('O peão do rei no centro.')])
    store().commitOpponentMove()
    expect(store().moveComments).toEqual([coachLine.text('O peão do rei no centro.')])
    expect(store().comment).toEqual(coachLine.text('As pretas espelham. Desenvolva o cavalo.'))
  })

  it('ends with the last move comment, the closing words of the practice', () => {
    reachNf3()
    store().handlePlayerMove('g1', 'f3')
    expect(store().status).toBe('completed')
    expect(store().comment).toEqual(coachLine.text('O cavalo ataca e5. É afogamento?'))
    expect(store().moveComments).toEqual([coachLine.text('O cavalo ataca e5. É afogamento?')])
  })

  it('drops it on a mistake, a hint and a restart', () => {
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
    store().handlePlayerMove('a2', 'a3')
    expect(store().moveComments).toEqual([])

    store().restartExercise()
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
    store().requestHint()
    expect(store().moveComments).toEqual([])

    store().restartExercise()
    expect(store().moveComments).toEqual([])
  })

  it('drops it on an illegal move', () => {
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
    expect(store().handlePlayerMove('g1', 'g4')).toBe(false)
    expect(store().comment).toEqual(coachLine.copy('illegalMove'))
    expect(store().moveComments).toEqual([])
  })
})

describe('the comment on a move without words of its own', () => {
  it('keeps nothing for the closing, so the end screen says no generic "good move"', () => {
    store().setupExercise(START, LINE, { exerciseId: 'ex' })
    store().handlePlayerMove('e2', 'e4')
    expect(store().moveComments).toEqual([])
  })
})
