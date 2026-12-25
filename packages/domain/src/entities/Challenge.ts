import type { IChallengeBoard, ChallengeBoardMove } from '../services/IChallengeBoard'
import type { VisualMarkers } from '../services/IPgnParser'

// A lesson for who is starting is a series of challenges: a position, one request and a rule the
// computer checks. The author writes the position and the request; the right answers come from
// the rules of chess (IChallengeBoard) when the course is imported, and what cannot be answered
// stops the import.

export const CHALLENGE_KINDS = ['move', 'verdict', 'squares', 'play'] as const
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number]

// What a move has to do to be right; `to:e4,e5` is a move that lands on one of the squares.
export const MOVE_RULES = ['mate', 'check', 'capture', 'safe-capture', 'flee', 'block'] as const
export type MoveRule = (typeof MOVE_RULES)[number] | `to:${string}`

// `attacked-by:e4` are the squares the piece on e4 attacks.
export const SQUARE_RULES = ['king-flights', 'hanging', 'checker'] as const
export type SquareRule = (typeof SQUARE_RULES)[number] | `attacked-by:${string}`

export type PositionStatus = 'mate' | 'check' | 'stalemate' | 'quiet'
export const VERDICTS = ['mate', 'check', 'stalemate'] as const
export type Verdict = (typeof VERDICTS)[number]

export const PLAY_GOALS = ['mate', 'promote', 'capture-all'] as const
export type PlayGoal = (typeof PLAY_GOALS)[number]

// still: passes whenever the rules let it. random: any move. defends: takes what it can, or runs
// to the centre.
export const PLAY_RIVALS = ['still', 'random', 'defends'] as const
export type PlayRival = (typeof PLAY_RIVALS)[number]

export const CHALLENGE_MAX_WORDS = 25
export const CHALLENGE_MAX_SQUARES = 8
export const PLAY_MAX_MOVES = 50

interface ChallengeBase {
  fen: string
  // The side at the bottom of the board.
  side: 'WHITE' | 'BLACK'
  ask: string
  // Drawn with the question.
  marks: VisualMarkers | null
  // Said after the right answer, when the author has something to add to the computed proof.
  after: string | null
}

export interface MoveChallenge extends ChallengeBase {
  kind: 'move'
  // Null when the author wrote the moves.
  rule: MoveRule | null
  accept: string[]
  // What to say of a wrong move the author expects, by SAN; it wins over the computed reason.
  misses: Record<string, string>
}

export interface VerdictChallenge extends ChallengeBase {
  kind: 'verdict'
  // Played on the board before the question. The answer is not here: it is read off the position.
  move: string | null
  choices: Verdict[]
}

export interface SquaresChallenge extends ChallengeBase {
  kind: 'squares'
  // Null when the author wrote the squares.
  rule: SquareRule | null
  squares: string[]
}

export interface PlayChallenge extends ChallengeBase {
  kind: 'play'
  goal: PlayGoal
  // The student's moves.
  limit: number
  rival: PlayRival
  // The arrow shows every move from the first one, and is not a help: showing comes before asking.
  guided?: true
}

export type Challenge = MoveChallenge | VerdictChallenge | SquaresChallenge | PlayChallenge

// A challenge as the file has it, before anything is checked. The tags are the ones of the PGN.
export interface ChallengeDraft {
  tags: Partial<Record<ChallengeTag, string>>
  fen: string
  side: 'WHITE' | 'BLACK'
  ask: string
  marks: VisualMarkers | null
  moves: DraftMove[]
}

export interface DraftMove {
  san: string
  comment: string
  // Marked with ? or ??.
  mistake: boolean
  // The line goes on, or the move carries marks: neither belongs in a challenge.
  extras: boolean
}

export const CHALLENGE_TAGS = ['Challenge', 'Accept', 'Choices', 'Goal', 'Limit', 'Rival', 'Guided', 'After'] as const
export type ChallengeTag = (typeof CHALLENGE_TAGS)[number]

const TAGS_OF: Record<ChallengeKind, readonly ChallengeTag[]> = {
  move: ['Accept'],
  verdict: ['Choices'],
  squares: ['Accept'],
  play: ['Goal', 'Limit', 'Rival', 'Guided'],
}

export class ChallengeError extends Error {}

// The challenge, with its right answers. Throws a ChallengeError with the reason, in the author's
// language, when it cannot be answered or asks nothing.
export function buildChallenge(draft: ChallengeDraft, board: IChallengeBoard): Challenge {
  const { tags, fen } = draft
  const kind = oneOf(CHALLENGE_KINDS, tags.Challenge, 'Challenge')
  const strange = CHALLENGE_TAGS.find((tag) => tags[tag] !== undefined && tag !== 'Challenge' && tag !== 'After' && !TAGS_OF[kind].includes(tag))
  if (strange) throw new ChallengeError(`[${strange}] não vale para um desafio "${kind}"`)
  const impossible = board.problem(fen)
  if (impossible) throw new ChallengeError(`posição impossível: ${impossible}`)
  if (draft.moves.some((move) => move.extras)) throw new ChallengeError('um desafio tem um lance só, sem continuação e sem marcas (as marcas vão na pergunta)')
  if (!draft.ask.trim()) throw new ChallengeError('falta o pedido, o comentário antes do primeiro lance')

  const base: ChallengeBase = {
    fen,
    side: draft.side,
    ask: sentence(draft.ask, 'o pedido'),
    marks: draft.marks,
    after: tags.After?.trim() ? sentence(tags.After, '[After]') : null,
  }
  switch (kind) {
    case 'move':
      return { kind, ...base, ...moveAnswers(draft, board) }
    case 'verdict':
      return { kind, ...base, ...verdictQuestion(draft, board) }
    case 'squares':
      return { kind, ...base, ...squareAnswers(draft, board) }
    case 'play':
      return { kind, ...base, ...playTerms(draft, board) }
  }
}

function moveAnswers({ tags, fen, moves }: ChallengeDraft, board: IChallengeBoard): Pick<MoveChallenge, 'rule' | 'accept' | 'misses'> {
  const legal = board.moves(fen)
  const written = moves.filter((move) => !move.mistake)
  const rule = tags.Accept === undefined ? null : moveRule(tags.Accept)
  if (rule && written.length > 0) throw new ChallengeError(`tem a regra [Accept "${rule}"] e também lances escritos: fique com um dos dois`)
  const spoken = written.find((move) => move.comment)
  if (spoken) throw new ChallengeError(`a frase depois do acerto vai em [After], não no lance ${spoken.san}`)

  const accept = rule ? legal.filter((move) => obeys(rule, move, legal, board.status(fen))).map((move) => move.san) : [...new Set(written.map((move) => move.san))]
  if (accept.length === 0) throw new ChallengeError(rule ? `nenhum lance cumpre a regra "${rule}"` : 'falta a resposta: [Accept] ou os lances certos')
  if (accept.length === legal.length) throw new ChallengeError('todo lance possível está certo: não há o que escolher')

  const misses: Record<string, string> = {}
  for (const { san, comment } of moves.filter((move) => move.mistake)) {
    if (accept.includes(san)) throw new ChallengeError(`${san} está marcado como erro, mas a regra aceita`)
    if (!comment) throw new ChallengeError(`falta dizer por que ${san} é erro`)
    misses[san] = sentence(comment, `a frase de ${san}`)
  }
  return { rule, accept, misses }
}

function obeys(rule: MoveRule, move: ChallengeBoardMove, legal: ChallengeBoardMove[], status: PositionStatus): boolean {
  switch (rule) {
    case 'mate':
      return move.mate
    case 'check':
      return move.check
    case 'capture':
      return move.capture
    case 'safe-capture':
      return move.capture && move.gain > 0
    case 'flee':
      return status === 'check' && move.byKing
    case 'block':
      return status === 'check' && !move.byKing && !move.capture
    default:
      return squaresOf(rule.slice('to:'.length)).includes(move.to)
  }
}

function moveRule(value: string): MoveRule {
  const rule = value.trim()
  if (rule.startsWith('to:')) return `to:${squareList(rule.slice('to:'.length)).join(',')}`
  return oneOf(MOVE_RULES, rule, 'Accept')
}

function verdictQuestion({ tags, fen, moves }: ChallengeDraft, board: IChallengeBoard): Pick<VerdictChallenge, 'move' | 'choices'> {
  if (moves.length > 1 || moves[0]?.mistake) throw new ChallengeError('"verdict" tem no máximo um lance, o que se joga antes da pergunta')
  if (moves[0]?.comment) throw new ChallengeError(`a frase depois do acerto vai em [After], não no lance ${moves[0].san}`)
  const move = moves[0]?.san ?? null
  const choices = [...new Set((tags.Choices ?? 'mate,check').split(',').map((choice) => oneOf(VERDICTS, choice, 'Choices')))]
  if (choices.length < 2) throw new ChallengeError('[Choices] precisa de duas ou três respostas')
  const answer = board.status(move ? (board.play(fen, move) ?? fen) : fen)
  if (answer === 'quiet') throw new ChallengeError('pergunta se é mate, mas a posição não tem xeque nem afogamento')
  if (!choices.includes(answer)) throw new ChallengeError(`a resposta certa ("${answer}") não está em [Choices]`)
  return { move, choices }
}

function squareAnswers({ tags, fen, moves }: ChallengeDraft, board: IChallengeBoard): Pick<SquaresChallenge, 'rule' | 'squares'> {
  if (moves.length > 0) throw new ChallengeError('"squares" pede casas, não lances')
  const accept = tags.Accept?.trim()
  if (!accept) throw new ChallengeError('falta a resposta em [Accept]: uma regra ou as casas')
  const rule = squareRule(accept)
  const squares = (rule ? squaresBy(rule, fen, board) : squareList(accept)).sort()
  if (squares.length === 0) throw new ChallengeError(`nenhuma casa cumpre a regra "${accept}"`)
  if (squares.length > CHALLENGE_MAX_SQUARES) throw new ChallengeError(`a resposta tem ${squares.length} casas (o limite é ${CHALLENGE_MAX_SQUARES})`)
  return { rule, squares }
}

function squareRule(value: string): SquareRule | null {
  if (value.startsWith('attacked-by:')) return `attacked-by:${squareList(value.slice('attacked-by:'.length)).join(',')}`
  return (SQUARE_RULES as readonly string[]).includes(value) ? (value as SquareRule) : null
}

function squaresBy(rule: SquareRule, fen: string, board: IChallengeBoard): string[] {
  switch (rule) {
    case 'king-flights':
      return board.moves(fen).filter((move) => move.byKing && !move.san.startsWith('O-O')).map((move) => move.to)
    case 'hanging':
      return board.winnable(fen)
    case 'checker':
      return board.checkers(fen)
    default:
      return board.attackedFrom(fen, rule.slice('attacked-by:'.length))
  }
}

function playTerms({ tags, fen, side, moves }: ChallengeDraft, board: IChallengeBoard): Pick<PlayChallenge, 'goal' | 'limit' | 'rival' | 'guided'> {
  if (moves.length > 0) throw new ChallengeError('"play" não tem lances escritos: a pessoa joga')
  const goal = oneOf(PLAY_GOALS, tags.Goal, 'Goal')
  const rival = oneOf(PLAY_RIVALS, tags.Rival ?? 'random', 'Rival')
  if (tags.Guided !== undefined && tags.Guided.trim() !== '1') throw new ChallengeError(`[Guided "${tags.Guided}"] não existe: use "1", ou tire a linha`)
  const limit = Number(tags.Limit)
  if (!Number.isInteger(limit) || limit < 1 || limit > PLAY_MAX_MOVES) throw new ChallengeError(`[Limit] precisa ser um número de 1 a ${PLAY_MAX_MOVES}`)
  const [pieces, turn] = fen.split(' ')
  if ((turn === 'w') !== (side === 'WHITE')) throw new ChallengeError('a partida começa com o lance do aluno: confira a FEN e [Orientation]')
  const status = board.status(fen)
  if (status === 'mate' || status === 'stalemate' || board.deadDraw(fen)) throw new ChallengeError('a partida começa acabada')
  const own = turn === 'w' ? /[QRBNP]/g : /[qrbnp]/g
  const theirs = turn === 'w' ? /[qrbnp]/g : /[QRBNP]/g
  if (goal === 'promote' && !(pieces.match(own) ?? []).some((piece) => piece.toLowerCase() === 'p')) throw new ChallengeError('a meta é promover, mas o aluno não tem peão')
  if (goal === 'capture-all' && !theirs.test(pieces)) throw new ChallengeError('a meta é capturar tudo, mas não há o que capturar')
  return { goal, limit, rival, ...(tags.Guided !== undefined && { guided: true }) }
}

function oneOf<T extends string>(options: readonly T[], value: string | undefined, tag: ChallengeTag): T {
  const found = options.find((option) => option === value?.trim())
  if (found) return found
  throw new ChallengeError(`[${tag} "${value ?? ''}"] não existe: use ${options.join(', ')}`)
}

const squaresOf = (list: string): string[] => [...new Set(list.split(',').map((square) => square.trim()))]

function squareList(list: string): string[] {
  const squares = squaresOf(list)
  const wrong = squares.find((square) => !/^[a-h][1-8]$/.test(square))
  if (wrong !== undefined) throw new ChallengeError(`"${wrong}" não é uma regra nem uma casa`)
  return squares
}

function sentence(text: string, name: string): string {
  const words = text.trim().split(/\s+/)
  if (words.length > CHALLENGE_MAX_WORDS) throw new ChallengeError(`${name} tem ${words.length} palavras (o limite é ${CHALLENGE_MAX_WORDS})`)
  return words.join(' ')
}

// [Takeaway], on the first chapter of a lesson that is played once: what the student leaves it with,
// said at the end.
export const readTakeaway = (raw: string | undefined): string | undefined => (raw?.trim() ? sentence(raw, '[Takeaway]') : undefined)

// The tags that give the same challenge back when it is imported again.
export function writeChallengeTags(challenge: Challenge): [ChallengeTag, string][] {
  const tags: [ChallengeTag, string][] = [['Challenge', challenge.kind]]
  if (challenge.kind === 'move' && challenge.rule) tags.push(['Accept', challenge.rule])
  if (challenge.kind === 'squares') tags.push(['Accept', challenge.rule ?? challenge.squares.join(',')])
  if (challenge.kind === 'verdict') tags.push(['Choices', challenge.choices.join(',')])
  if (challenge.kind === 'play') {
    tags.push(['Goal', challenge.goal], ['Limit', String(challenge.limit)], ['Rival', challenge.rival])
    if (challenge.guided) tags.push(['Guided', '1'])
  }
  if (challenge.after) tags.push(['After', challenge.after])
  return tags
}

// The series kept with an exercise (Exercise.challenges); null for an exercise without one.
export function parseChallenges(stored: unknown): Challenge[] | null {
  if (!Array.isArray(stored) || stored.length === 0) return null
  const known = stored.every((item: unknown) => typeof item === 'object' && item !== null && 'kind' in item && (CHALLENGE_KINDS as readonly unknown[]).includes(item.kind))
  return known ? (stored as Challenge[]) : null
}

// "<lesson title> | Desafio 1": the chapters of the file that make the series.
export const isChallengeTitle = (title: string): boolean => / \| desafio\b[^|]*$/i.test(title)
