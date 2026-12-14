import type { OpeningStyle } from './OpeningStyle'

// The style quiz: eight questions, three of them on the board from real games. Each answer adds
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

// Positions replayed from the games with chess.js; options checked as legal (web test) and
// evaluated with Stockfish (every option stays playable).
export const STYLE_QUIZ: readonly QuizQuestion[] = [
  {
    kind: 'preference',
    id: 'showOff',
    options: [prefer('mate', 'Aggressive'), prefer('endgame', 'Universal'), prefer('noPlan', 'Positional'), prefer('defence', 'Solid')],
  },
  {
    kind: 'preference',
    id: 'piece',
    options: [prefer('queen', 'Aggressive'), prefer('knight', 'Positional'), prefer('bishop', 'Solid'), prefer('rook', 'Universal')],
  },
  {
    kind: 'board',
    id: 'morphy',
    fen: 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10',
    moveNumber: 10,
    sideToMove: 'w',
    game: { white: 'Morphy', black: 'Brunswick & Isouard', place: 'Paris', year: 1858 },
    master: 'Morphy',
    masterMove: 'Nxb5',
    options: [move('Nxb5', 'c3', 'b5', 'Aggressive'), move('Bxf6', 'g5', 'f6', 'Universal'), move('Bd3', 'c4', 'd3', 'Solid')],
  },
  {
    kind: 'preference',
    id: 'clock',
    options: [prefer('complicate', 'Aggressive'), prefer('trade', 'Universal'), prefer('improve', 'Positional'), prefer('close', 'Solid')],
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
    options: [
      move('Na4', 'b6', 'a4', 'Aggressive'),
      move('Bxf3', 'g4', 'f3', 'Universal'),
      move('Nbd7', 'b6', 'd7', 'Positional'),
      move('h6', 'h7', 'h6', 'Solid'),
    ],
  },
  {
    kind: 'preference',
    id: 'gambit',
    options: [prefer('accept', 'Aggressive'), prefer('calculate', 'Universal'), prefer('develop', 'Positional'), prefer('decline', 'Solid')],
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
    options: [
      move('Ba7', 'e3', 'a7', 'Positional'),
      move('Bg5', 'e3', 'g5', 'Aggressive'),
      move('Bh6', 'e3', 'h6', 'Universal'),
      move('Nh2', 'f3', 'h2', 'Solid'),
    ],
  },
  {
    kind: 'preference',
    id: 'afterLoss',
    options: [prefer('tactics', 'Aggressive'), prefer('masters', 'Positional'), prefer('ownMistakes', 'Solid'), prefer('endgames', 'Universal')],
  },
]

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

// The position printed on the card: a quiz move of the archetype's own style.
const SIGNATURE: Record<StyleArchetype, { question: string; san: string }> = {
  Aggressive: { question: 'fischer', san: 'Na4' },
  Positional: { question: 'karpov', san: 'Ba7' },
  Solid: { question: 'morphy', san: 'Bd3' },
  Universal: { question: 'morphy', san: 'Bxf6' },
}

export function signatureOf(style: StyleArchetype): { question: BoardQuestion; option: QuizMoveOption } {
  const { question: id, san } = SIGNATURE[style]
  const question = STYLE_QUIZ.find((q): q is BoardQuestion => q.kind === 'board' && q.id === id)
  const option = question?.options.find((o) => o.san === san)
  if (!question || !option) throw new Error(`No signature position for ${style}`)
  return { question, option }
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
