import { Injectable } from '@nestjs/common'
import { Chess } from 'chess.js'
import {
  BEST_MAX_PRICE,
  bareSan,
  balanceText,
  boardKey,
  foldText,
  inEnglishLetters,
  moveLabel,
  priceOf,
  questionBoard,
  sideToMove,
  verdictText,
  writtenMoves,
  type AssistantArrow,
  type AssistantFacts,
  type AssistantGame,
  type AssistantLine,
  type EngineLine,
  type EngineNote,
  type GatheredMaterial,
  type IPositionReader,
  type JudgedMove,
  type MentionedMove,
  type PositionQuestion,
} from '@chess-openings/domain'
import { ChessWrapper } from '../chess'
import { materialOf, numberedLine, passTurn, play, positionsAlong } from './board'
import { mentionedMoves } from './mentioned-moves'
import { QUESTION_WORDS, type PieceLetter } from './words'

const LINES_OF_THE_POSITION = 3
const LINE_ON_THE_BOARD = 6

@Injectable()
export class PositionReaderService implements IPositionReader {
  replay(startFen: string | null, moves: readonly string[]): AssistantGame | null {
    const start = startFen ?? ChessWrapper.STARTING_FEN
    if (ChessWrapper.fenProblem(start)) return null
    const game: AssistantGame = { fens: [start], sans: [] }
    for (const san of moves) {
      const move = play(game.fens[game.fens.length - 1], san)
      if (!move) return null
      game.sans.push(move.san)
      game.fens.push(move.after)
    }
    return game
  }

  mentioned(question: PositionQuestion): { moves: MentionedMove[]; illegal: string[] } {
    return mentionedMoves(question)
  }

  // A move nobody listed is measured by the position it leads to.
  boardsToMeasure(game: AssistantGame, moves: readonly MentionedMove[]): string[] {
    const boards = moves.flatMap(({ fen, san }) => [fen, play(fen, san)?.after ?? fen])
    return [...new Set([game.fens[game.fens.length - 1], ...boards].map(boardKey))]
  }

  facts(material: GatheredMaterial): AssistantFacts {
    const { game, student, language, mentioned, illegal, notes, quick, popular, excerpts, question } = material
    const fen = questionBoard({ game })
    const quickLine = quick && positionsAlong(fen, quick.san).length > 0 ? [quick] : []
    const measured = notes.get(boardKey(fen)) ?? []
    const best = (measured.length > 0 ? measured : quickLine).slice(0, LINES_OF_THE_POSITION).map((note) => withMaterial(fen, note))
    const plain = foldText(question)
    const facts = {
      game,
      student,
      best,
      quick: measured.length === 0 && best.length > 0,
      mentioned,
      judged: mentioned.flatMap((move) => judge(move, notes) ?? []),
      illegal,
      popular,
      excerpts,
      aboutOpponent: QUESTION_WORDS[language].opponentPlan.test(plain),
      concept: mentioned.length === 0 && QUESTION_WORDS[language].concept.test(plain),
    }
    return { ...facts, text: describe(question, facts) }
  }

  // Both sides can often play the same "e4". The number written in the answer, the move the
  // student named and whose plan the question is about say which one it is.
  arrow(san: string, facts: AssistantFacts, answer: string): AssistantArrow | null {
    const fen = questionBoard(facts)
    const passed = passTurn(fen)
    const turn = sideToMove(fen)
    const same = (other: string) => bareSan(other) === bareSan(san)
    const numbered = writtenMoves(inEnglishLetters(answer)).filter((move) => move.number && same(move.san))
    if (numbered.length > 0) {
      const board = [fen, passed].find((candidate) => candidate && numbered.some((move) => sideToMove(candidate) === (move.byBlack ? 'b' : 'w') && candidate.split(' ')[5] === move.number))
      return board ? arrowOn(board, san) : null
    }
    const named = facts.mentioned.find((move) => same(move.san))
    // A move of an earlier position is already on the board, or its moment is gone.
    if (named?.when === 'before') return null
    const isBest = facts.best.some((line) => same(line.san[0]))
    const opponent = facts.student === 'w' ? 'b' : 'w'
    const side = named ? sideToMove(named.fen) : facts.aboutOpponent ? opponent : isBest ? turn : facts.student
    const board = side === turn ? fen : passed
    return board ? arrowOn(board, san) : null
  }

  line(facts: AssistantFacts, firstMove?: string): AssistantLine | null {
    const fen = questionBoard(facts)
    const here = facts.judged.filter((move) => move.when === 'now')
    // The question is about another moment: the lines of this board do not answer it.
    if (facts.mentioned.length > 0 && !facts.mentioned.some((move) => move.when === 'now')) return null
    const lines = [...here.map((move) => move.line), ...facts.best]
    const line = firstMove ? lines.find(({ san }) => bareSan(san[0]) === bareSan(firstMove)) : lines[0]
    if (!line) return null
    const san = line.san.slice(0, Math.min(LINE_ON_THE_BOARD, positionsAlong(fen, line.san).length))
    return san.length > 1 ? { fen, san, label: numberedLine(fen, san) } : null
  }

  numbered(fen: string, moves: readonly string[]): string {
    return numberedLine(fen, moves)
  }
}

function arrowOn(fen: string, san: string): AssistantArrow | null {
  const move = play(fen, san)
  return move && { san: move.san, from: move.from, to: move.to }
}

// Material is read where the exchanges are over; in a line of captures only, at its end.
function withMaterial(fen: string, { san, cp, mate }: EngineNote): EngineLine {
  let current = fen
  let quiet: string | null = null
  for (const next of san) {
    const move = play(current, next)
    if (!move) break
    current = move.after
    if (!move.captured) quiet = current
  }
  return { san, cp, mate, material: materialOf(quiet ?? current) - materialOf(fen) }
}

function judge(move: MentionedMove, notes: ReadonlyMap<string, EngineNote[]>): JudgedMove[] | null {
  const here = notes.get(boardKey(move.fen))
  if (!here?.length) return null
  const listed = here.find((note) => bareSan(note.san[0]) === bareSan(move.san))
  const played = play(move.fen, move.san)
  const next = played && notes.get(boardKey(played.after))?.[0]
  const note = listed ?? (next ? { ...next, san: [move.san, ...next.san] } : null)
  if (!note) return null
  const [line, best] = [withMaterial(move.fen, note), withMaterial(move.fen, here[0])]
  return [{ ...move, line, best: priceOf({ fen: move.fen, line, best }) === 0 ? line : best }]
}

const SIDES = { w: 'brancas', b: 'pretas' } as const
const PIECE_NAMES: Record<PieceLetter, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' }
const PIECE_PLURALS: [string, string][] = [['p', 'peões'], ['n', 'cavalos'], ['b', 'bispos'], ['r', 'torres'], ['q', 'damas']]
const MATCHES = { same: 'mostra esta mesma posição', near: 'posição a um ou dois lances desta', structure: 'mesma estrutura de peões' }
const MOMENTS = { now: '', before: ' (lance de antes na partida)', threat: ' (se fosse a vez dele)' }

// What the model reads, in Portuguese whatever the screen's language: one text to test.
function describe(question: string, facts: Omit<AssistantFacts, 'text'>): string {
  const fen = questionBoard(facts)
  const { game, best, judged, mentioned, excerpts } = facts
  const lines: string[] = [
    '<posicao>',
    `Lances até aqui: ${game.sans.length > 0 ? numberedLine(game.fens[0], game.sans) : '(posição inicial da lição)'}`,
    `É a vez das ${SIDES[sideToMove(fen)]}. O aluno joga de ${SIDES[facts.student]}.`,
    `Peças: ${piecesOf(fen)}`,
    `Contagem: ${countOf(fen)}.`,
    '</posicao>',
    '<motor>',
  ]
  if (best.length === 0) lines.push('O motor não calculou esta posição. Não diga quem está melhor.')
  if (facts.quick) lines.push('Cálculo rápido, menos certo que o do curso.')
  best.forEach((line, i) => lines.push(`${i + 1}º lance do motor: ${numberedLine(fen, line.san.slice(0, 7))} => ${balanceText(line.cp, 'pt')}${materialLeft(line)}.`))
  for (const move of judged) {
    const price = priceOf(move)
    const instead = price > BEST_MAX_PRICE ? ` Ali o motor prefere ${moveLabel(move.fen, move.best.san[0])}: ${numberedLine(move.fen, move.best.san.slice(0, 5))} => ${balanceText(move.best.cp, 'pt')}.` : ''
    lines.push(`Lance citado pelo aluno: ${move.label}${MOMENTS[move.when]}: ${verdictText(move, 'pt')}. Linha: ${numberedLine(move.fen, move.line.san.slice(0, 7))} => ${balanceText(move.line.cp, 'pt')}${materialLeft(move.line)}.${instead}`)
  }
  for (const move of mentioned) {
    if (!judged.some(({ san, fen: board }) => san === move.san && board === move.fen)) lines.push(`Lance citado pelo aluno: ${move.label}${MOMENTS[move.when]}: possível, mas o motor não calculou.`)
  }
  for (const move of facts.illegal) lines.push(`O aluno citou "${tidy(move)}", que não é lance possível em nenhum momento desta partida.`)
  if (facts.popular.length > 0) lines.push(`Alunos nesta posição jogam: ${facts.popular.slice(0, 5).map(({ san, share }) => `${san} ${Math.round(share * 100)}%`).join(', ')}.`)
  lines.push('</motor>', '<aulas>')
  if (excerpts.length === 0) lines.push('Duas buscas nas aulas e nada sobre isso.')
  excerpts.forEach(({ excerpt, shown, match }, i) => {
    lines.push(`<trecho n="${i + 1}" aula="${tidy(excerpt.title).replace(/"/g, "'")}"${match ? ` tela="${MATCHES[match]}"` : ''}>${tidy(shown)}</trecho>`)
  })
  lines.push('</aulas>', '<pergunta>', tidy(question), '</pergunta>')
  return lines.join('\n')
}

// Nobody closes our tags from inside a question or a transcript.
const tidy = (text: string): string => text.replace(/[<>]/g, ' ').replace(/\p{Cc}+/gu, ' ').trim()

function materialLeft({ material }: EngineLine): string {
  if (material === 0) return ', material igual ao de agora no fim da linha'
  return `, e ${material > 0 ? 'brancas' : 'pretas'} com ${Math.abs(material)} ponto(s) de material a mais do que agora no fim da linha`
}

function piecesOf(fen: string): string {
  const bySide = { w: [] as string[], b: [] as string[] }
  for (const row of new Chess(fen).board()) for (const piece of row) if (piece) bySide[piece.color].push(`${PIECE_NAMES[piece.type]} ${piece.square}`)
  return `brancas: ${bySide.w.join(', ')}. Pretas: ${bySide.b.join(', ')}.`
}

// Counting is where a language model slips.
function countOf(fen: string): string {
  const letters = [...fen.split(' ')[0]]
  const count = (letter: string) => letters.filter((other) => other === letter).length
  const uneven = PIECE_PLURALS.filter(([letter]) => count(letter.toUpperCase()) !== count(letter))
  return uneven.length > 0 ? uneven.map(([letter, name]) => `${name}: brancas ${count(letter.toUpperCase())}, pretas ${count(letter)}`).join('; ') : 'material igual'
}
