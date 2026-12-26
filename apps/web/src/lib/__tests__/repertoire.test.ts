import { describe, expect, it } from 'vitest'
import type { OfferedAnswer, RepertoireGapDetail, RepertoirePage, RepertoireSide } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { answerIdea, boardAfter, chesscomText, gapTitle, judgeOwnMove, lineText, nextGap, numbered, practiceTree, ratingText, repeatedText, shareText, sourceText, withoutMove } from '../repertoire'

const [en, pt, es] = (['en', 'pt', 'es'] as const).map((locale) => messagesFor(locale).repertoire)

const answer = (over: Partial<OfferedAnswer>): OfferedAnswer => ({ san: 'd5', share: 0.4, loss: 0, facts: [], taughtBy: null, setup: null, joins: null, ...over })
const gap = (over: Partial<RepertoireGapDetail> = {}): RepertoireGapDetail => ({ line: ['d4'], moveNumber: 1, reach: 0.217, essential: true, games: 1000, volume: 'enough', answers: [], checked: [], ...over })
const side = (color: 'white' | 'black', over: Partial<RepertoireSide> = {}): RepertoireSide => ({ color, ready: [1, 0, 0, 0, 0], gap: null, essentialGaps: 0, started: false, ...over })
const page = (over: Partial<RepertoirePage> = {}): RepertoirePage => ({ band: 'FROM_1000', bandSource: null, side: 'black', white: side('white'), black: side('black'), chosenToday: 0, readAt: '2026-12-25T00:00:00Z', ...over })

describe('the gap as a sentence', () => {
  it('counts the opponents out of the next 20', () => {
    expect(gapTitle(en, 'en', 'black', gap())).toBe('With Black, about 4 of your next 20 opponents will play 1.d4.')
    expect(gapTitle(pt, 'pt', 'black', gap())).toBe('De pretas, uns 4 dos seus próximos 20 adversários vão jogar 1.d4.')
  })

  it('says one in how many when it is less than two of them', () => {
    expect(gapTitle(en, 'en', 'white', gap({ line: ['d4', 'g6'], reach: 0.0337 }))).toBe('With White, about 1 in 30 opponents will answer 1.d4 with 1...g6.')
    expect(gapTitle(es, 'es', 'white', gap({ line: ['d4', 'g6'], reach: 0.0337 }))).toBe('Con blancas, 1 de cada 30 rivales responde a 1.d4 con 1...g6.')
  })

  it('leaves a long way to the board', () => {
    expect(gapTitle(en, 'en', 'white', gap({ line: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5'], reach: 0.02 }))).toBe('With White, about 1 in 50 opponents will reach this position.')
  })

  it('asks for the first move of all', () => {
    expect(gapTitle(en, 'en', 'white', gap({ line: [], reach: 1 }))).toBe('With White, what is your first move?')
  })
})

it('writes moves in the letters of the reader', () => {
  expect(numbered(3, 'Nc6', 'en')).toBe('2...Nc6')
  expect(numbered(3, 'Nc6', 'pt')).toBe('2...Cc6')
  expect(lineText(['e4', 'e5', 'Nf3'], 'pt')).toBe('1.e4 e5 2.Cf3')
})

describe('what an answer does', () => {
  it('starts with what the student already plays', () => {
    expect(answerIdea(en, 'en', answer({ setup: { courseName: 'London System' }, facts: [{ kind: 'castles' }] }), 1)).toBe('The same move as in your course: London System.')
    expect(answerIdea(en, 'en', answer({ joins: { san: 'c4', courseName: 'French Defense' } }), 1)).toBe('If 2.c4 comes next, it is your French Defense.')
    expect(answerIdea(pt, 'pt', answer({ joins: { san: 'c4', courseName: null } }), 1)).toBe('Se vier 2.c4, você já sabe o que jogar.')
  })

  it('says at most two facts of the board', () => {
    const facts: OfferedAnswer['facts'] = [{ kind: 'claims-center' }, { kind: 'frees-bishop', square: 'c8' }, { kind: 'castles' }]
    expect(answerIdea(en, 'en', answer({ facts }), 1)).toBe('Claims the center and frees your c8 bishop.')
    expect(answerIdea(pt, 'pt', answer({ facts: [{ kind: 'attacks', piece: 'q', square: 'd5' }] }), 1)).toBe('Ataca a dama de d5.')
  })

  it('says nothing when nothing was checked', () => expect(answerIdea(en, 'en', answer({}), 1)).toBeNull())
})

it('gives no percentage over few games', () => {
  const [most, other] = [answer({ share: 0.41 }), answer({ san: 'Nf6', share: 0.2 })]
  expect(shareText(en.answers, 'en', gap({ answers: [most, other] }), most)).toBe('The most played of these at your rating: 41%')
  expect(shareText(en.answers, 'en', gap({ answers: [most, other] }), other)).toBe('20% play it at your rating')
  expect(shareText(en.answers, 'en', gap({ answers: [most, other], volume: 'few' }), most)).toBeNull()
})

describe('a move of the student', () => {
  const checked = [
    { san: 'g5', loss: 2.31, reply: 'Bxg5' },
    { san: 'h5', loss: 1, reply: null },
    { san: 'a6', loss: 0.4, reply: 'e4' },
  ]

  it('is to confirm when it gives a pawn away', () => {
    expect(judgeOwnMove(en.own, 'en', 'g5', gap({ checked }))).toEqual({ verdict: 'costly', text: 'It is about 2.3 pawns worse than the best move. The reply is 2.Bxg5.' })
    expect(judgeOwnMove(pt.own, 'pt', 'h5', gap({ checked }))).toEqual({ verdict: 'costly', text: 'Fica uns 1 peão atrás do melhor lance.' })
  })

  it('is fine otherwise, and says so when nobody checked it', () => {
    expect(judgeOwnMove(en.own, 'en', 'a6', gap({ checked }))).toEqual({ verdict: 'sound', text: en.own.sound })
    expect(judgeOwnMove(en.own, 'en', 'b6', gap({ checked }))).toEqual({ verdict: 'unknown', text: en.own.unknown })
  })
})

describe('the gap after an answer', () => {
  const common = gap()
  const rare = gap({ essential: false, reach: 0.012 })

  it('is of the same side while something common is missing there', () => {
    expect(nextGap(page({ black: side('black', { gap: common }), white: side('white', { gap: common }) }), 'black')).toEqual({ side: 'black', enough: false })
    expect(nextGap(page({ black: side('black', { gap: rare }), white: side('white', { gap: common }) }), 'black')).toEqual({ side: 'white', enough: false })
  })

  it('is enough for today after a few answers, or when only rare ones are left', () => {
    expect(nextGap(page({ black: side('black', { gap: common }), chosenToday: 3 }), 'black')).toEqual({ side: 'black', enough: true })
    expect(nextGap(page({ black: side('black', { gap: rare }) }), 'white')).toEqual({ side: 'black', enough: true })
  })

  it('is none when both sides are done', () => expect(nextGap(page(), 'black')).toBeNull())
})

it('plays the line on the board, and reads the hand', () => {
  const board = boardAfter(['d4'])
  expect(board.fen).toBe('rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1')
  expect(board.lastMove).toEqual(['d2', 'd4'])
  expect(board.moves.get('g8')).toEqual(expect.arrayContaining(['f6', 'h6']))
  expect(board.sanOf('g8', 'f6')).toBe('Nf6')
  expect(board.sanOf('g8', 'g5')).toBeNull()
})

it('says where the numbers come from', () => {
  expect(sourceText(en, 'en', { games: 1234567, band: 'FROM_1000', date: 'December 25, 2026' })).toBe(
    '1,234,567 public Lichess games where the two players average 1000 to 1400, blitz or slower, counted on December 25, 2026. Ratings are the Lichess ones; the Chess.com number, when shown, is an approximate conversion.',
  )
})

it('gives the band in Chess.com numbers only where they were measured', () => {
  expect((['UP_TO_1000', 'FROM_1000', 'FROM_1800'] as const).map((band) => chesscomText(en.band, band))).toEqual([null, '~500 to 950', 'above ~1550'])
})

describe('the line played in practice', () => {
  it('starts at the first move of the game, and the student plays their own side', () => {
    const tree = practiceTree({ id: 'c', color: 'black', line: ['d4', 'd5', 'Bf4'], san: 'Nf6' })
    expect(tree.map(({ san, isOpponentResponse }) => [san, isOpponentResponse])).toEqual([['d4', true], ['d5', false], ['Bf4', true], ['Nf6', false]])
    expect(tree[3].parentId).toBe(tree[2].id)
    expect(practiceTree({ id: 'c', color: 'white', line: [], san: 'e4' })).toMatchObject([{ san: 'e4', parentId: null, isOpponentResponse: false }])
  })
})

describe('what the games say', () => {
  const read = { speed: 'blitz', rating: 900, games: 20, lichess: 1360, comparison: 'within', band: 'FROM_1000' } as const

  it('gives the rating as an estimate, in the scale the numbers use', () => {
    expect(ratingText(en.games.band, 'en', read, 'chesscom')).toBe('900 blitz on Chess.com is about 1360 on Lichess.')
    expect(ratingText(en.games.band, 'en', { ...read, rating: 1430 }, 'lichess')).toBe('Your last 20 blitz games are around 1430 on Lichess.')
  })

  it('converts nothing outside what was measured', () => {
    expect(ratingText(en.games.band, 'en', { ...read, rating: 420, lichess: null, comparison: 'below' }, 'chesscom')).toBe('Your last 20 blitz games are around 420 on Chess.com.')
    expect(ratingText(en.games.band, 'en', { ...read, rating: 3431, lichess: null, comparison: 'above', band: 'FROM_1800' }, 'chesscom')).toBe('Your last 20 blitz games are around 3431 on Chess.com.')
  })

  it('says a move as the student would', () => {
    expect(repeatedText(en, 'en', { color: 'white', line: [], san: 'e4' })).toBe('With White, your first move is 1.e4.')
    expect(repeatedText(pt, 'pt', { color: 'black', line: ['e4', 'e5', 'Nf3'], san: 'Nc6' })).toBe('De pretas, você responde 1.e4 e5 2.Cf3 com 2...Cc6.')
  })

  it('takes away what came behind a move they do not play, and nothing else', () => {
    const move = (color: 'white' | 'black', line: string, san: string) => ({ color, line: line.split(' ').filter(Boolean), san })
    const [first, reply, behind, other] = [move('black', 'e4', 'e5'), move('black', 'd4', 'd5'), move('black', 'e4 e5 Nf3', 'Nc6'), move('white', 'e4 e5', 'Nf3')]
    expect(withoutMove([first, reply, behind, other], 0)).toEqual([first, reply, other])
    expect(withoutMove([first, reply, behind, other], 1)).toEqual([first, reply, behind, other])
  })
})
