import { describe, expect, it } from 'vitest'
import {
  FIRST_WIN_MOVES,
  GAME_LADDER,
  LIGHT_BENTO,
  ladderChange, ladderPlace,
  opponentArmy,
  opponentOf,
  piecesReceived,
  reachedMoveLimit,
  rungOf,
  toLadderGame,
  type LadderGame,
  playerStart,
  type PlayerStart,
  type RecordedLadderGame,
} from '../GameLadder'
import { ODDS_STARTS, isGameStart, isOddsStart } from '../GameStart'
import { STARTING_FEN } from '../LessonBranch'

const game = (rung: number, outcome: LadderGame['outcome'], unaided = true): LadderGame => ({
  startFen: GAME_LADDER[rung].startFen,
  level: GAME_LADDER[rung].level,
  outcome,
  unaided,
  fromLesson: false,
})
const win = (rung: number) => game(rung, 'win')
const loss = (rung: number) => game(rung, 'loss')
const [FIRST_WIN, PAWNS, MINOR, NO_QUEEN, ALL, BENTO, CLARA, DAVI] = GAME_LADDER.keys()
const place = (games: LadderGame[], from: PlayerStart = 'unknown') => {
  const { rung, winsToGo } = ladderPlace(games, { from })
  return [rung, winsToGo]
}

describe('the rungs', () => {
  it('give the opponent more pieces one rung at a time, and then a stronger opponent', () => {
    expect(GAME_LADDER.map((rung) => rung.key)).toEqual(['first-win', 'pawns', 'minor-pieces', 'no-queen', 'all-pieces', 'l400', 'l600', 'l800', 'l1000', 'l1200', 'l1400', 'l1600'])
    expect(GAME_LADDER.map((rung) => opponentArmy(rung.startFen).length)).toEqual([2, 8, 12, 14, 15, 15, 15, 15, 15, 15, 15, 15])
    expect(piecesReceived(PAWNS)).toEqual(['p', 'p', 'p', 'p', 'p', 'p'])
    expect(piecesReceived(MINOR)).toEqual(['n', 'n', 'b', 'b'])
    expect(piecesReceived(NO_QUEEN)).toEqual(['r', 'r'])
    expect(piecesReceived(ALL)).toEqual(['q'])
    expect(piecesReceived(BENTO)).toEqual([])
    expect(piecesReceived(FIRST_WIN)).toEqual([])
  })

  it('are told apart by the start and the opponent of the stored game', () => {
    for (const [i] of GAME_LADDER.entries()) expect(rungOf(win(i))).toBe(i)
    expect(rungOf({ ...win(PAWNS), startFen: ODDS_STARTS.pawns.replace(' 0 1', ' 3 9') })).toBe(PAWNS)
    expect(rungOf({ ...win(PAWNS), level: 'l1000' })).toBeNull()
    expect(rungOf({ ...win(CLARA), level: null })).toBeNull()
    expect(rungOf({ ...win(CLARA), startFen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1' })).toBeNull()
  })

  it('take the end of a lesson as a game against that opponent', () => {
    const fromLesson = { startFen: 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', fromLesson: true }
    expect(rungOf({ ...fromLesson, level: 'l600' })).toBe(CLARA)
    expect(rungOf({ ...fromLesson, level: LIGHT_BENTO })).toBeNull()
  })

  it('start from positions the server knows', () => {
    expect(GAME_LADDER.every((rung) => isGameStart(rung.startFen))).toBe(true)
    expect(isOddsStart(STARTING_FEN)).toBe(false)
    expect(isGameStart('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')).toBe(false)
  })

  it('keep the name of the opponent when he plays lightly', () => {
    expect(opponentOf(LIGHT_BENTO)).toBe('l400')
    expect(opponentOf('l600')).toBe('l600')
    expect(opponentOf(null)).toBeNull()
  })
})

describe('reachedMoveLimit', () => {
  it('ends only the first win, after its last move', () => {
    expect(reachedMoveLimit(ODDS_STARTS.firstWin, FIRST_WIN_MOVES - 1)).toBe(false)
    expect(reachedMoveLimit(ODDS_STARTS.firstWin, FIRST_WIN_MOVES)).toBe(true)
    expect(reachedMoveLimit(ODDS_STARTS.pawns, 90)).toBe(false)
  })
})

describe('toLadderGame', () => {
  const stored: RecordedLadderGame = {
    startFen: STARTING_FEN,
    moveCount: 40,
    player: 'white',
    ending: 'checkmate',
    studentMoves: 20,
    level: 'l600',
    hints: 0,
    undos: 0,
    evalShown: false,
    lessonId: null,
  }

  it('takes a mate in any number of moves, given or received', () => {
    expect(toLadderGame({ ...stored, moveCount: 7, studentMoves: 4 })).toMatchObject({ outcome: 'win', unaided: true, fromLesson: false })
    expect(toLadderGame({ ...stored, moveCount: 8, studentMoves: 4 })).toMatchObject({ outcome: 'loss' })
  })

  it('takes a resign as a loss only after enough moves', () => {
    expect(toLadderGame({ ...stored, ending: 'resigned' })).toMatchObject({ outcome: 'loss' })
    expect(toLadderGame({ ...stored, ending: 'resigned', studentMoves: 4 })).toMatchObject({ outcome: null })
  })

  it('knows a win with help and a game that came from a lesson', () => {
    expect(toLadderGame({ ...stored, moveCount: 41, undos: 2, lessonId: 'x' })).toMatchObject({ outcome: 'win', unaided: false, fromLesson: true })
  })
})

describe('playerStart', () => {
  const nothing = { knowsMoves: false, tutorialLessonDone: false, openingLessonDone: false }

  it.each([
    ['learning on the trail', { ...nothing, tutorialLessonDone: true }, 'zero', FIRST_WIN],
    ['with no sign at all', nothing, 'unknown', FIRST_WIN],
    ['who said they know the moves', { ...nothing, knowsMoves: true, tutorialLessonDone: true }, 'knows', CLARA],
    ['who did an opening lesson', { ...nothing, openingLessonDone: true, tutorialLessonDone: true }, 'knows', CLARA],
  ] as const)('of a student %s, before the first game', (_who, signs, start, rung) => {
    expect(playerStart(signs)).toBe(start)
    expect(place([], start)).toEqual([rung, rung === FIRST_WIN ? 1 : 2])
  })

  it('counts the games over and the losses at the end of them, for the warnings', () => {
    const read = (games: LadderGame[]) => {
      const { games: played, lossesInARow } = ladderPlace(games, { from: 'zero' })
      return [played, lossesInARow]
    }
    expect(read([])).toEqual([0, 0])
    expect(read([win(FIRST_WIN), loss(PAWNS), loss(FIRST_WIN)])).toEqual([3, 2])
    expect(read([loss(FIRST_WIN), loss(FIRST_WIN), game(FIRST_WIN, 'draw')])).toEqual([3, 0])
    expect(read([game(FIRST_WIN, null)])).toEqual([0, 0])
  })

  it('never goes back to the first win once it is won', () => {
    expect(ladderPlace([loss(FIRST_WIN)], { from: 'zero' })).toMatchObject({ rung: FIRST_WIN, hasWon: false })
    expect(ladderPlace([win(FIRST_WIN), loss(PAWNS)], { from: 'zero' })).toMatchObject({ rung: PAWNS, winsToGo: 2, hasWon: true })
    expect(place([win(FIRST_WIN), win(PAWNS), win(PAWNS), loss(MINOR), loss(PAWNS), loss(PAWNS)])).toEqual([PAWNS, 2])
  })

  it('lets who knows the moves climb from the first win once they choose to play it', () => {
    expect(place([win(FIRST_WIN)], 'knows')).toEqual([PAWNS, 2])
    expect(place([loss(CLARA)], 'knows')).toEqual([BENTO, 2])
  })
})

describe('ladderPlace', () => {
  it('starts at the first win for who never finished a game', () => {
    expect(ladderPlace([], { from: 'unknown' })).toMatchObject({
      rung: 0,
      key: 'first-win',
      startFen: ODDS_STARTS.firstWin,
      winsToGo: 1,
      next: { key: 'pawns', level: LIGHT_BENTO, receives: ['p', 'p', 'p', 'p', 'p', 'p'] },
    })
    expect(place([game(CLARA, null)])).toEqual([FIRST_WIN, 1])
  })

  it('goes up after the first win of all, and after two in a row from there on', () => {
    expect(place([win(FIRST_WIN)])).toEqual([PAWNS, 2])
    expect(place([win(FIRST_WIN), win(PAWNS)])).toEqual([PAWNS, 1])
    expect(place([win(FIRST_WIN), win(PAWNS), win(PAWNS)])).toEqual([MINOR, 2])
  })

  it('goes down after one loss, and never below the first win', () => {
    expect(place([win(0), win(1), win(1), loss(2)])).toEqual([PAWNS, 2])
    expect(place([loss(0), loss(0)])).toEqual([FIRST_WIN, 1])
  })

  it('starts the count of wins again after a loss', () => {
    expect(place([win(0), win(1), win(1), win(2), loss(2), win(1)])).toEqual([PAWNS, 1])
  })

  it('stays after a draw or a win with help, which do not break the run either', () => {
    expect(place([win(0), win(1), game(1, 'draw'), game(1, 'win', false)])).toEqual([PAWNS, 1])
    expect(place([win(0), win(1), game(1, 'draw'), win(1)])).toEqual([MINOR, 2])
    expect(place([game(0, 'win', false)])).toEqual([FIRST_WIN, 1])
  })

  it('jumps to who the student chose and beat, and ignores what says nothing new', () => {
    // On the way up, a win against Davi counts as the first of his rung.
    expect(place([win(0), win(DAVI)])).toEqual([DAVI, 1])
    // Losing to someone stronger, or beating someone weaker, moves nothing.
    expect(place([win(0), win(1), loss(DAVI), win(0)])).toEqual([PAWNS, 1])
  })

  it('keeps who already chose among the opponents where the list began, never below it', () => {
    expect(place([game(CLARA, 'draw')])).toEqual([CLARA, 2])
    expect(place([loss(CLARA)])).toEqual([BENTO, 2])
    expect(place([loss(CLARA), loss(BENTO), loss(BENTO)])).toEqual([BENTO, 2])
    expect(place([win(DAVI), win(DAVI)])).toEqual([DAVI + 1, 2])
  })

  it('gives the first win to who is learning the moves, even after losing to the listed ones', () => {
    expect(place([loss(BENTO), loss(CLARA)], 'zero')).toEqual([FIRST_WIN, 1])
    // A win against Bento already is more than that.
    expect(place([loss(BENTO), win(BENTO)], 'zero')).toEqual([BENTO, 1])
    // Leaving the trail later does not take the place away from who already climbed from there.
    expect(place([loss(BENTO), win(FIRST_WIN), win(PAWNS)])).toEqual([PAWNS, 1])
  })

  it('stops at the last opponent', () => {
    const top = GAME_LADDER.length - 1
    expect(ladderPlace([win(top), win(top), win(top)], { from: 'unknown' })).toMatchObject({ rung: top, winsToGo: 0, next: null })
  })
})

describe('ladderChange', () => {
  const change = (games: LadderGame[]) => {
    const from = ladderPlace(games.slice(0, -1), { from: 'unknown' }).rung
    return ladderChange(games[games.length - 1], { from, place: ladderPlace(games, { from: 'unknown' }) })
  }

  it('says which way the game moved the rung', () => {
    expect(change([win(FIRST_WIN)])).toBe('up')
    expect(change([win(FIRST_WIN), win(PAWNS)])).toBeNull()
    expect(change([win(FIRST_WIN), win(PAWNS), win(PAWNS)])).toBe('up')
    expect(change([win(FIRST_WIN), loss(PAWNS)])).toBeNull()
    expect(change([win(FIRST_WIN), win(PAWNS), win(PAWNS), loss(MINOR)])).toBe('down')
    expect(change([loss(FIRST_WIN)])).toBeNull()
  })

  it('says nothing when the game only told where the student already was', () => {
    expect(change([loss(CLARA)])).toBeNull()
    expect(change([win(DAVI)])).toBeNull()
  })
})
