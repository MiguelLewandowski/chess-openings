import { describe, expect, it } from 'vitest'
import { askHelp, challengeHelp, isRightMove, isRunOver, isSecondRound, isStillAsked, missChallenge, nextChallenge, parseRun, runAttempt, solveChallenge, startRun, type ChallengeRun } from '../ChallengeSeries'

const miss = (run: ChallengeRun, times: number, impossible = false): ChallengeRun => (times === 0 ? run : miss(missChallenge(run, { impossible }), times - 1, impossible))
const answer = (run: ChallengeRun, misses = 0) => nextChallenge(solveChallenge(miss(run, misses)))

describe('the run through a series of challenges', () => {
  it('ends after the last one when nothing went wrong', () => {
    const run = answer(answer(startRun(2)))
    expect(isRunOver(run)).toBe(true)
    expect(runAttempt(run)).toEqual({ mistakes: 0, pieceHints: 0, revealedMoves: 0, bestCombo: 2 })
  })

  it('helps more at each miss, and never past the answer', () => {
    expect([0, 1, 2, 3, 7].map((n) => challengeHelp(miss(startRun(1), n)))).toEqual(['none', 'none', 'piece', 'answer', 'answer'])
  })

  it('asks again, once and at the end, what did not come out by itself', () => {
    let run = answer(answer(answer(startRun(3), 1)), 3)
    expect(run.order).toEqual([0, 1, 2, 0, 2])
    expect(isSecondRound(run)).toBe(true)
    // Missing it again brings the help back, but neither the count nor a third time.
    run = answer(run, 3)
    run = answer(run)
    expect(isRunOver(run)).toBe(true)
    expect(run.results).toEqual(['missed', 'clean', 'shown'])
    expect(runAttempt(run)).toEqual({ mistakes: 1, pieceHints: 0, revealedMoves: 1, bestCombo: 1 })
  })

  it('counts an impossible move for the help, not as a wrong answer', () => {
    expect(answer(miss(startRun(1), 1, true)).results).toEqual(['clean'])
    expect(answer(miss(startRun(1), 2, true)).results).toEqual(['piece'])
    expect(answer(missChallenge(missChallenge(startRun(1)), { impossible: true })).results).toEqual(['piece'])
  })

  it('gives the next help to who asks for it', () => {
    const piece = askHelp(startRun(1))
    expect([challengeHelp(piece), challengeHelp(askHelp(piece))]).toEqual(['piece', 'answer'])
    expect(askHelp(piece).results).toEqual(['shown'])
  })

  it('goes on only from an answered challenge, and answers it once', () => {
    const run = startRun(2)
    expect(nextChallenge(run)).toBe(run)
    const solved = solveChallenge(run)
    expect(missChallenge(solved)).toBe(solved)
  })

  it('comes back from the browser where it was, and past an answer already given', () => {
    const stuck = miss(answer(startRun(3)), 2)
    expect(parseRun(JSON.parse(JSON.stringify(stuck)), 3)).toEqual(stuck)
    expect(parseRun(solveChallenge(stuck), 3)?.at).toBe(2)
    expect(parseRun(stuck, 4)).toBeNull()
    expect(parseRun({ ...stuck, results: ['ok', null, null] }, 3)).toBeNull()
    expect(parseRun({ ...stuck, order: [0, 1, 9] }, 3)).toBeNull()
    expect(parseRun(null, 3)).toBeNull()
  })

  it('takes a mate for right whatever was asked', () => {
    expect(isRightMove({ accept: ['Rxb7'] }, 'Rxb7')).toBe(true)
    expect(isRightMove({ accept: ['Rxb7'] }, 'Rb8#')).toBe(true)
    expect(isRightMove({ accept: ['Rxb7'] }, 'Rb8+')).toBe(false)
  })
})

describe('an answer that stays hidden', () => {
  it('is the one of a challenge still to be asked a second time', () => {
    let run = nextChallenge(solveChallenge(missChallenge(startRun(2))))
    expect([isStillAsked(run, 0), isStillAsked(run, 1)]).toEqual([true, true])
    run = nextChallenge(solveChallenge(run))
    expect([isStillAsked(run, 0), isStillAsked(run, 1)]).toEqual([true, false])
    expect(isStillAsked(nextChallenge(solveChallenge(run)), 0)).toBe(false)
  })
})
