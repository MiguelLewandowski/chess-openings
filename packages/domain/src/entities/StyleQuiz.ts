import type { OpeningStyle } from './OpeningStyle'

// The style quiz: twelve questions, four of them on the board from real games. Each answer adds
// weights per archetype; the archetype with most points is the result and recommends a path.
// The texts (questions, notes, names of the archetypes) live in the web dictionaries, keyed by
// the ids below; this file holds only what decides the result and what must be checked as chess.

// Stored as is (DB, session, localStorage): the key, never a display name.
export type StyleArchetype = 'Aggressive' | 'Positional' | 'Solid' | 'Universal'

export const STYLE_ARCHETYPES: readonly StyleArchetype[] = ['Aggressive', 'Positional', 'Solid', 'Universal']

export function isStyleArchetype(value: string | null | undefined): value is StyleArchetype {
  return !!value && (STYLE_ARCHETYPES as readonly string[]).includes(value)
}

export type StyleWeights = Partial<Record<StyleArchetype, number>>

export interface QuizMoveOption {
  id: string
  san: string
  from: string
  to: string
  weights: StyleWeights
  // Not a mistake: an engine keeps it within reach of the master's move.
  playable: boolean
}

export interface QuizGameCredit {
  white: string
  black: string
  place: string
  year: number
}

export interface BoardQuestion {
  kind: 'board'
  id: string
  fen: string
  moveNumber: number
  sideToMove: 'w' | 'b'
  game: QuizGameCredit
  // Who played the move in the game (the master's surname).
  master: string
  masterMove: string
  options: QuizMoveOption[]
}

export interface PreferenceOption {
  id: string
  weights: StyleWeights
}

export interface PreferenceQuestion {
  kind: 'preference'
  id: string
  options: PreferenceOption[]
}

export type QuizQuestion = BoardQuestion | PreferenceQuestion

// A move on the board says more than a preference: it weighs twice.
const BOARD = 2
const PREFERENCE = 1

const move = (san: string, from: string, to: string, style: StyleArchetype): QuizMoveOption => ({
  id: san,
  san,
  from,
  to,
  weights: { [style]: BOARD },
  playable: true,
})

const prefer = (id: string, style: StyleArchetype): PreferenceOption => ({ id, weights: { [style]: PREFERENCE } })

// Positions replayed from the games with chess.js; options checked as legal (web test). On the
// board, every option is a real choice: Stockfish 19 keeps the four within about 0.4 pawn of each
// other (docs/quiz/perguntas-avaliacao.md), so no move is "the right one" and the answer shows a
// taste, not strength. Each question offers exactly one option per archetype.
export const STYLE_QUIZ: readonly QuizQuestion[] = [
  {
    kind: 'preference',
    id: 'showOff',
    options: [prefer('mate', 'Aggressive'), prefer('endgame', 'Universal'), prefer('noPlan', 'Positional'), prefer('defence', 'Solid')],
  },
  {
    kind: 'board',
    id: 'karpov1990',
    fen: 'r2q1rk1/1p4bp/p1npb1p1/3Npp1n/2P1P3/3BBP2/PP1Q2PP/2KR2NR w - - 2 13',
    moveNumber: 13,
    sideToMove: 'w',
    game: { white: 'Karpov', black: 'Kasparov', place: 'Lyon', year: 1990 },
    master: 'Karpov',
    masterMove: 'Bb6',
    options: [move('exf5', 'e4', 'f5', 'Aggressive'), move('Bb6', 'e3', 'b6', 'Positional'), move('Kb1', 'c1', 'b1', 'Solid'), move('Ne2', 'g1', 'e2', 'Universal')],
  },
  {
    kind: 'preference',
    id: 'clock',
    options: [prefer('complicate', 'Aggressive'), prefer('trade', 'Universal'), prefer('improve', 'Positional'), prefer('close', 'Solid')],
  },
  {
    kind: 'preference',
    id: 'piece',
    options: [prefer('queen', 'Aggressive'), prefer('knight', 'Positional'), prefer('bishop', 'Solid'), prefer('rook', 'Universal')],
  },
  {
    kind: 'board',
    id: 'petrosian1979',
    fen: 'r1bq1rk1/6bp/pn1p4/1p1Ppp1n/1P6/1BN1BP2/P2QN1PP/2R2RK1 b - - 3 18',
    moveNumber: 18,
    sideToMove: 'b',
    game: { white: 'Timman', black: 'Petrosian', place: 'Rio de Janeiro', year: 1979 },
    master: 'Petrosian',
    masterMove: 'Nf6',
    options: [move('f4', 'f5', 'f4', 'Aggressive'), move('Nc4', 'b6', 'c4', 'Positional'), move('Nf6', 'h5', 'f6', 'Solid'), move('Bd7', 'c8', 'd7', 'Universal')],
  },
  {
    kind: 'preference',
    id: 'gambit',
    options: [prefer('accept', 'Aggressive'), prefer('giveBack', 'Universal'), prefer('develop', 'Positional'), prefer('decline', 'Solid')],
  },
  {
    kind: 'preference',
    id: 'draw',
    options: [prefer('fight', 'Aggressive'), prefer('squeeze', 'Positional'), prefer('accept', 'Solid'), prefer('endgame', 'Universal')],
  },
  {
    kind: 'board',
    id: 'kasparov2003',
    fen: 'r2qr1k1/1b1nbppp/p1pp1n2/1p2p3/4P3/P2P1N1P/BPP2PP1/R1BQRNK1 w - - 0 14',
    moveNumber: 14,
    sideToMove: 'w',
    game: { white: 'Kasparov', black: 'Kramnik', place: 'Linares', year: 2003 },
    master: 'Kasparov',
    masterMove: 'Ng3',
    options: [move('g4', 'g2', 'g4', 'Aggressive'), move('Ng3', 'f1', 'g3', 'Positional'), move('Bd2', 'c1', 'd2', 'Solid'), move('c3', 'c2', 'c3', 'Universal')],
  },
  {
    kind: 'preference',
    id: 'joy',
    options: [prefer('attack', 'Aggressive'), prefer('plan', 'Positional'), prefer('stop', 'Solid'), prefer('grind', 'Universal')],
  },
  {
    kind: 'preference',
    id: 'endgameChoice',
    options: [prefer('race', 'Aggressive'), prefer('knight', 'Positional'), prefer('fortress', 'Solid'), prefer('rooks', 'Universal')],
  },
  {
    kind: 'board',
    id: 'carlsen2010',
    fen: 'r2qrbk1/1bpn1ppp/p2p1n2/1p2p3/P2PP3/2PB1N1P/1P1N1PP1/R1BQR1K1 b - - 2 14',
    moveNumber: 14,
    sideToMove: 'b',
    game: { white: 'Anand', black: 'Carlsen', place: 'Bilbao', year: 2010 },
    master: 'Carlsen',
    masterMove: 'c6',
    options: [move('d5', 'd6', 'd5', 'Aggressive'), move('c5', 'c7', 'c5', 'Positional'), move('c6', 'c7', 'c6', 'Solid'), move('exd4', 'e5', 'd4', 'Universal')],
  },
  {
    kind: 'preference',
    id: 'afterLoss',
    options: [prefer('tactics', 'Aggressive'), prefer('masters', 'Positional'), prefer('ownMistakes', 'Solid'), prefer('endgames', 'Universal')],
  },
]

// The positions printed on the style cards. They are famous moments (Morphy's and Fischer's
// sacrifices), which is right for a card and wrong for a question: a quiz with a brilliant move
// among its options asks "can you find it?", not "what do you like?". So they live apart.
export const STYLE_CARD_POSITIONS: readonly BoardQuestion[] = [
  {
    kind: 'board',
    id: 'morphy',
    fen: 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10',
    moveNumber: 10,
    sideToMove: 'w',
    game: { white: 'Morphy', black: 'Brunswick & Isouard', place: 'Paris', year: 1858 },
    master: 'Morphy',
    masterMove: 'Nxb5',
    options: [move('Nxb5', 'c3', 'b5', 'Aggressive'), move('Bxf6', 'g5', 'f6', 'Universal')],
  },
  {
    // Petrosian's own move, so the Guardian's card shows what its champion played. Same game as
    // the quiz question, kept apart so the card does not change when the questions do.
    kind: 'board',
    id: 'petrosian',
    fen: 'r1bq1rk1/6bp/pn1p4/1p1Ppp1n/1P6/1BN1BP2/P2QN1PP/2R2RK1 b - - 3 18',
    moveNumber: 18,
    sideToMove: 'b',
    game: { white: 'Timman', black: 'Petrosian', place: 'Rio de Janeiro', year: 1979 },
    master: 'Petrosian',
    masterMove: 'Nf6',
    options: [move('Nf6', 'h5', 'f6', 'Solid')],
  },
  {
    kind: 'board',
    id: 'fischer',
    fen: 'r2q1rk1/pp2ppbp/1np2np1/2Q3B1/3PP1b1/2N2N2/PP3PPP/3RKB1R b K - 6 11',
    moveNumber: 11,
    sideToMove: 'b',
    game: { white: 'Byrne', black: 'Fischer', place: 'New York', year: 1956 },
    master: 'Fischer',
    masterMove: 'Na4',
    options: [move('Na4', 'b6', 'a4', 'Aggressive')],
  },
  {
    kind: 'board',
    id: 'karpov',
    fen: 'r1rq1bk1/1n1b1p1p/3p1np1/1p1Pp3/1Pp1P3/2P1BNNP/R2Q1PP1/1B2R1K1 w - - 2 24',
    moveNumber: 24,
    sideToMove: 'w',
    game: { white: 'Karpov', black: 'Unzicker', place: 'Nice', year: 1974 },
    master: 'Karpov',
    masterMove: 'Ba7',
    options: [move('Ba7', 'e3', 'a7', 'Positional')],
  },
]

// The order the options are shown in: shuffled, so no style always sits on top, but fixed per
// question (seeded by its id) so the server and the browser render the same list.
export function optionOrder<T extends QuizMoveOption | PreferenceOption>(question: { id: string; options: readonly T[] }): T[] {
  let seed = 2166136261
  for (const char of question.id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const order = [...question.options]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

export const ARCHETYPE_PATH: Record<StyleArchetype, OpeningStyle> = {
  Aggressive: 'TACTICAL',
  Positional: 'POSITIONAL',
  Solid: 'POSITIONAL',
  Universal: 'BALANCED',
}

// The world champion each archetype is compared with.
export const ARCHETYPE_CHAMPION: Record<StyleArchetype, string> = {
  Aggressive: 'Mikhail Tal',
  Positional: 'Anatoly Karpov',
  Solid: 'Tigran Petrosian',
  Universal: 'Magnus Carlsen',
}

export interface StyleTraits {
  initiative: number
  calculation: number
  structure: number
  defence: number
}

// The marks of the style card (1 to 5): a portrait of the archetype, not a measure of the player.
export const ARCHETYPE_TRAITS: Record<StyleArchetype, StyleTraits> = {
  Aggressive: { initiative: 5, calculation: 4, structure: 2, defence: 2 },
  Positional: { initiative: 2, calculation: 3, structure: 5, defence: 4 },
  Solid: { initiative: 1, calculation: 3, structure: 4, defence: 5 },
  Universal: { initiative: 3, calculation: 4, structure: 4, defence: 3 },
}

// The position printed on the card: a move of the archetype's own style. Where the master played
// another move (Universal: Morphy took on b5), the card has to say so (`playedInGame`).
const SIGNATURE: Record<StyleArchetype, { question: string; san: string }> = {
  Aggressive: { question: 'fischer', san: 'Na4' },
  Positional: { question: 'karpov', san: 'Ba7' },
  Solid: { question: 'petrosian', san: 'Nf6' },
  Universal: { question: 'morphy', san: 'Bxf6' },
}

export function signatureOf(style: StyleArchetype): { question: BoardQuestion; option: QuizMoveOption; playedInGame: boolean } {
  const { question: id, san } = SIGNATURE[style]
  const question = STYLE_CARD_POSITIONS.find((q) => q.id === id)
  const option = question?.options.find((o) => o.san === san)
  if (!question || !option) throw new Error(`No signature position for ${style}`)
  return { question, option, playedInGame: option.san === question.masterMove }
}

// When points are level: more answers wins; then the calmer style, Universal first (a level
// result is, after all, a balanced one).
const TIE_ORDER: readonly StyleArchetype[] = ['Universal', 'Positional', 'Solid', 'Aggressive']

export function primaryStyle(weights: StyleWeights): StyleArchetype {
  let best: StyleArchetype = TIE_ORDER[0]
  let bestWeight = -Infinity
  for (const style of TIE_ORDER) {
    const weight = weights[style] ?? 0
    if (weight > bestWeight) {
      best = style
      bestWeight = weight
    }
  }
  return best
}

export interface StyleQuizResult {
  archetype: StyleArchetype
  scores: Record<StyleArchetype, number>
  // The main style of each answer, in quiz order.
  picks: StyleArchetype[]
  path: OpeningStyle
}

/** Answers map a question id to the chosen option id; an unanswered (skipped) question counts for nothing. */
export function scoreStyleQuiz(answers: Readonly<Record<string, string>>, questions: readonly QuizQuestion[] = STYLE_QUIZ): StyleQuizResult {
  for (const id of Object.keys(answers)) {
    if (!questions.some((q) => q.id === id)) throw new Error(`Unknown quiz question: ${id}`)
  }

  const scores: Record<StyleArchetype, number> = { Aggressive: 0, Positional: 0, Solid: 0, Universal: 0 }
  const counts: Record<StyleArchetype, number> = { Aggressive: 0, Positional: 0, Solid: 0, Universal: 0 }
  const picks: StyleArchetype[] = []

  for (const question of questions) {
    const chosen = answers[question.id]
    if (chosen === undefined) continue
    const option = (question.options as readonly (QuizMoveOption | PreferenceOption)[]).find((o) => o.id === chosen)
    if (!option) throw new Error(`Unknown option ${chosen} for quiz question ${question.id}`)
    for (const style of STYLE_ARCHETYPES) scores[style] += option.weights[style] ?? 0
    const pick = primaryStyle(option.weights)
    counts[pick] += 1
    picks.push(pick)
  }

  const archetype = [...TIE_ORDER].sort((a, b) => scores[b] - scores[a] || counts[b] - counts[a] || TIE_ORDER.indexOf(a) - TIE_ORDER.indexOf(b))[0]
  return { archetype, scores, picks, path: ARCHETYPE_PATH[archetype] }
}

export interface QuizReveal {
  matchesMaster: boolean
  // The player chose another move and it is playable too: the honest line under the reveal.
  bothPlayable: boolean
}

export function revealAnswer(question: BoardQuestion, chosenSan: string): QuizReveal {
  const option = question.options.find((o) => o.san === chosenSan)
  if (!option) throw new Error(`Unknown option ${chosenSan} for quiz question ${question.id}`)
  const matchesMaster = option.san === question.masterMove
  return { matchesMaster, bothPlayable: !matchesMaster && option.playable }
}

/** "10.Nxb5", "11...Na4": the move as a book prints it. */
export function quizMoveLabel(question: BoardQuestion, san: string): string {
  return `${question.moveNumber}${question.sideToMove === 'w' ? '.' : '...'}${san}`
}
