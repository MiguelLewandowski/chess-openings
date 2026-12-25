import { Injectable } from '@nestjs/common'
import {
  ASSISTANT_ANSWER_MAX_WORDS,
  BEST_MAX_PRICE,
  bareSan,
  countWords,
  foldText,
  inEnglishLetters,
  isGeneral,
  moveLabel,
  priceOf,
  questionBoard,
  saysExactly,
  sideToMove,
  writtenMoves,
  type AnswerProblem,
  type AnswerRules,
  type AssistantDraft,
  type AssistantFacts,
  type EngineLine,
  type IAnswerChecker,
} from '@chess-openings/domain'
import { canPlay, legalMoves, materialOf, passTurn, pieceOn, play, positionsAlong } from './board'
import { ANSWER_WORDS, pieceNamed, type AnswerWords } from './words'

const MAX_SOURCES = 3
const PROOF_MIN_WORDS = 4

type Report = (rule: string, reason: string) => void

// Every rule is code: no model checks another model. The reasons are in Portuguese, like the
// instructions: only the model reads them.
@Injectable()
export class AnswerCheckerService implements IAnswerChecker {
  check(draft: AssistantDraft, facts: AssistantFacts, { language, names }: AnswerRules): AnswerProblem[] {
    // A refusal is written by code, whatever the draft says.
    if (draft.refusal !== 'none') return []
    const problems: AnswerProblem[] = []
    const report: Report = (rule, reason) => problems.push({ rule, reason })
    const text = inEnglishLetters(draft.answer.normalize('NFC')).trim()
    if (!text) return [{ rule: 'empty', reason: 'A resposta veio vazia.' }]

    const words = ANSWER_WORDS[language]
    const boards = boardsOf(facts)
    const count = countWords(text)
    if (count > ASSISTANT_ANSWER_MAX_WORDS) report('size', `A resposta tem ${count} palavras; o máximo é ${ASSISTANT_ANSWER_MAX_WORDS}.`)
    checkMoves(text, facts, boards, words, report)
    checkPieces(foldText(text), boards, words, report)
    if (!isGeneral(draft, facts)) checkClaims(text, facts, words, report)
    else if (words.engine.test(foldText(text))) report('origin', 'Resposta "geral" não fala do motor.')
    checkSources(draft, text, facts, words, report)
    checkVoice(text, words, names, report)
    return problems
  }
}

// The boards the answer may talk about: the game, the engine's lines, the moves the student named
// and what the classes show.
function boardsOf({ game, best, judged, mentioned, excerpts }: AssistantFacts): string[] {
  const boards = new Set(game.fens)
  const walk = (fen: string, sans: string[]) => positionsAlong(fen, sans).forEach((board) => boards.add(board))
  for (const line of best) walk(game.fens[game.fens.length - 1], line.san)
  for (const { fen, san } of mentioned) {
    boards.add(fen)
    walk(fen, [san])
  }
  for (const move of judged) {
    walk(move.fen, move.line.san)
    walk(move.fen, move.best.san)
  }
  for (const { excerpt } of excerpts) for (const board of excerpt.boards) if (legalMoves(board).length > 0) boards.add(board)
  return [...boards]
}

function knownMoves({ game, best, judged, mentioned, excerpts, popular }: AssistantFacts): Set<string> {
  return new Set(
    [
      ...game.sans,
      ...best.flatMap((line) => line.san),
      ...mentioned.map((move) => move.san),
      ...judged.flatMap((move) => [...move.line.san, ...move.best.san]),
      ...excerpts.flatMap(({ excerpt }) => writtenMoves(inEnglishLetters(excerpt.text)).map((move) => move.san)),
      ...popular.map((move) => move.san),
    ].map(bareSan),
  )
}

function checkMoves(text: string, facts: AssistantFacts, boards: string[], words: AnswerWords, report: Report) {
  const known = knownMoves(facts)
  const plain = foldText(text)
  const passed = boards.flatMap((board) => passTurn(board) ?? [])
  // The answer may walk down a line: each move that fits opens the next board.
  let trail: string[] = []
  for (const { san, index, raw, number, byBlack } of writtenMoves(text)) {
    const before = plain.slice(Math.max(0, index - 22), index)
    const isSquare = /^[a-h][1-8]$/.test(san)
    const strong = words.asMoveStrong.test(before)
    const isMove = !isSquare || !!number || strong || words.asMove.test(before)
    const possible = [...trail, ...boards].filter((board) => canPlay(board, san))
    const right = number ? possible.filter((board) => board.split(' ')[5] === number && (sideToMove(board) === 'b') === byBlack) : possible
    if (right.length > 0) {
      const next = play(right[0], san)
      if (next) trail = [next.after, ...trail].slice(0, 12)
      if (isMove && !known.has(san)) report('loose_move', `${raw} é possível, mas não está nos fatos: ninguém conferiu esse lance.`)
      continue
    }
    if (!isMove) continue
    if (number && possible.length > 0) {
      report('move', `${raw} está com o número errado: naquele momento da partida não é esse lance.`)
      continue
    }
    // The other side's plan: possible if it were their turn.
    if (!number && (isSquare || known.has(san)) && passed.some((board) => canPlay(board, san))) continue
    // "and h7?": the square, not a move.
    if (isSquare && !number && !strong) continue
    report('move', `${raw} não é lance possível na posição nem nas linhas.`)
  }
}

// "the bishop on d3": such a piece stands there, or can go there.
function checkPieces(plain: string, boards: string[], words: AnswerWords, report: Report) {
  for (const [whole, name, link, square] of plain.matchAll(words.pieceAt)) {
    const piece = pieceNamed(words.pieces, name)
    const mayArrive = !/^(?:de|from)$/.test(link)
    const found = boards.some((board) => {
      if (pieceOn(board, square) === piece) return true
      const passed = passTurn(board)
      return mayArrive && [...legalMoves(board), ...(passed ? legalMoves(passed) : [])].some((move) => move.piece === piece && move.to === square)
    })
    if (!found) report('piece', `"${whole}": não há essa peça nessa casa em nenhuma posição dos fatos.`)
  }
}

interface Judgment {
  fen: string
  san: string
  label: string
  line: EngineLine
  best: EngineLine
}

function checkClaims(text: string, facts: AssistantFacts, words: AnswerWords, report: Report) {
  const board = questionBoard(facts)
  const measured: Judgment[] = [
    ...facts.judged,
    ...facts.best.map((line) => ({ fen: board, san: line.san[0], label: moveLabel(board, line.san[0]), line, best: facts.best[0] })),
  ]
  const recent = facts.game.fens.slice(-6).map((fen) => Math.abs(materialOf(fen) - materialOf(board)))
  const mostMaterial = Math.max(0, ...recent, ...measured.flatMap(({ line, best }) => [Math.abs(line.material), Math.abs(best.material)]))
  const someone = (min: number) => measured.some(({ line, best }) => Math.abs(line.cp) >= min || Math.abs(best.cp) >= min)
  let previous: Judgment[] = []

  for (const sentence of text.split(/(?<=[.!?;:])\s+/).filter(Boolean)) {
    const plain = foldText(sentence)
    const claims = (pattern: RegExp) => {
      const match = pattern.exec(plain)
      return match && !words.negation.test(plain.slice(0, match.index)) ? match : null
    }
    if (measured.length === 0) {
      if (claims(words.anyJudgment)) report('claim', 'O motor não calculou esta posição: não diga quem está melhor nem quem ganha.')
      continue
    }
    const moves = writtenMoves(sentence)
    const named = measured.filter((judgment) => moves.some((move) => move.san === bareSan(judgment.san) && (!move.number || judgment.label.startsWith(`${move.number}.`))))
    if (named.length > 0) previous = named
    const about = named.length > 0 ? named : previous

    if (named.length > 0 && claims(words.engineFirst) && !words.secondChoice.test(plain) && !named.some((move) => priceOf(move) <= BEST_MAX_PRICE)) {
      report('claim', `O motor não põe ${named.map((move) => move.label).join(' nem ')} em primeiro. O primeiro é ${moveLabel(named[0].fen, named[0].best.san[0])}: diga isso antes e trate o outro como opção.`)
    }
    const win = claims(words.winning)
    if (win) checkGain(win, plain, { words, over: words.won, mostMaterial, someoneWins: someone(200), verb: 'ganha' }, report)
    const loss = claims(words.losing)
    if (loss) checkGain(loss, plain, { words, over: words.lost, mostMaterial, someoneWins: someone(200), verb: 'perde' }, report)

    if (claims(words.equal)) {
      const judged = about.length > 0 ? about : measured.slice(0, 1)
      if (!judged.some(({ line }) => Math.abs(line.cp) <= 60)) report('claim', 'O motor não vê a posição igual.')
    }
    const better = claims(words.sideBetter)
    if (better) {
      const sign = words.whiteWord.test(better[1]) ? 1 : -1
      const judged = about.length > 0 ? about : measured
      if (!judged.some(({ line, best }) => line.cp * sign >= 25 || best.cp * sign >= 25)) report('claim', `O motor não vê as ${sign > 0 ? 'brancas' : 'pretas'} melhores ali.`)
      else if (words.strongly.test(better[2]) && !judged.some(({ line }) => line.cp * sign >= 100)) report('claim', `"${better[2]}" é forte demais para o que o motor diz.`)
    }
    if (named.length > 0 && claims(words.grave) && !named.some((move) => priceOf(move) >= 120)) report('claim', `O motor não trata ${named[0].label} como erro grave.`)
    if (claims(words.givesMate) && !measured.some(({ line, best }) => line.mate !== null || best.mate !== null)) report('claim', 'O motor não vê mate.')
    if (named.length === 1 && priceOf(named[0]) >= 120 && claims(words.praise)) report('claim', `${named[0].label} é erro para o motor; não elogie.`)
  }
}

// "wins a pawn", "loses the game": the material or the evaluation must be there.
function checkGain(
  match: RegExpExecArray,
  plain: string,
  { words, over, mostMaterial, someoneWins, verb }: { words: AnswerWords; over: RegExp; mostMaterial: number; someoneWins: boolean; verb: string },
  report: Report,
) {
  const rest = plain.slice(match.index + match[0].length, match.index + match[0].length + 40)
  const target = words.material.exec(rest)
  if (target && target.index < 14) {
    if (mostMaterial < (words.pawn.test(target[1]) ? 1 : 2)) report('claim', `Nenhuma linha do motor ${verb} "${target[1]}".`)
    return
  }
  const aboutTheGame = words.game.test(rest) || over.test(match[0]) || /^\s*(?:[.!,;:]|$)/.test(rest)
  if (aboutTheGame && !someoneWins) report('claim', `"${match[0]}" é forte demais: o motor não vê ninguém ganhando.`)
}

function checkSources(draft: AssistantDraft, text: string, facts: AssistantFacts, words: AnswerWords, report: Report) {
  const plain = foldText(text)
  if (draft.sources.length > MAX_SOURCES) report('source', `No máximo ${MAX_SOURCES} fontes.`)
  const seen = new Set<number>()
  for (const { excerpt: number, proof } of draft.sources) {
    const found = facts.excerpts[number - 1]
    if (!found) {
      report('source', `O trecho ${number} não existe.`)
      continue
    }
    if (seen.has(number)) report('source', `O trecho ${number} aparece duas vezes.`)
    seen.add(number)
    if (countWords(proof) < PROOF_MIN_WORDS) report('source', `O apoio do trecho ${number} é curto demais: copie de 5 a 15 palavras seguidas.`)
    else if (!saysExactly(found.shown, proof)) report('source', `O apoio do trecho ${number} não está no trecho, palavra por palavra.`)
  }

  if (words.lecturesSilent.test(plain)) report('silence', 'Não diga que as aulas não falam disso: ninguém viu todas.')
  const saysNotFound = words.notFound.test(plain)
  if (saysNotFound && facts.excerpts.length > 0) report('not_found', 'Há trechos das aulas nos fatos. Use o que servir como fonte ("o mais perto que achei nas aulas"), ou responda pelo motor sem falar das aulas.')
  if ((draft.origin === 'lecture' || draft.origin === 'both') && draft.sources.length === 0) report('origin', `Origem "${draft.origin}" pede pelo menos uma fonte.`)
  if (words.lectures.test(plain) && draft.sources.length === 0 && !saysNotFound) report('source', 'Você atribuiu algo às aulas sem dar a fonte.')
  // Between quotes, only what was said, in a source the answer gives.
  for (const [, quote] of text.matchAll(/[“"]([^”"]+)[”"]/g)) {
    if (countWords(quote) >= PROOF_MIN_WORDS && !draft.sources.some(({ excerpt }) => facts.excerpts[excerpt - 1] && saysExactly(facts.excerpts[excerpt - 1].shown, quote))) report('quote', `"${quote}" está entre aspas e não é fala da aula.`)
  }
}

function checkVoice(text: string, words: AnswerWords, names: string[], report: Report) {
  const plain = foldText(text)
  if (words.firstPerson.test(text.replace(/\bI (?:did not|didn't|could not|couldn't) find\b/g, ''))) report('first_person', 'Não fale em primeira pessoa do singular: você não é o professor.')
  for (const name of peopleIn(text, plain, names)) report('name', `Não cite pessoas: "${name}".`)
  if (/https?:|www\.|<\/?[a-z]|```|[{}]/i.test(text)) report('format', 'Escreva só texto corrido, sem link, código nem marcação.')
  if (words.minute.test(plain)) report('minute', 'Não escreva minuto nem número de aula: o programa põe.')
  if (/[+-]\s?\d+[.,]\d|\bcentip/.test(plain)) report('score', 'Não escreva a nota do motor em número.')
  if (words.backstage.test(plain)) report('backstage', 'Não fale de instruções, de "trechos" nem do programa; para o aluno são "as aulas".')
  if (/\?\s*$/.test(text)) report('invitation', 'Não termine com pergunta.')
}

// Openings and pieces of chess vocabulary that carry a capital letter. Any other name in the
// middle of a sentence is somebody.
const CAPITALIZED = new Set(
  ('colle zukertort koltanowski black white elo siciliana sicilian francesa french caro kann carokann italiana italian espanhola espanola spanish ruy lopez escandinava scandinavian ' +
    'eslava slav semi catala catalan catalana londres london india indiana indian king queen kings queens nimzo bogo grunfeld benoni holandesa dutch stonewall pirc moderna modern philidor petrov ' +
    'russa russian rusa escocesa scotch escoces vienense vienna vienesa inglesa english reti bird trompowsky najdorf dragao dragon sveshnikov merano meran berlim berlin berlines marshall evans benko ' +
    'budapeste budapest alekhine tarrasch tartakower winawer advance classica classical giuoco piano greco rei dama rey reina gambito gambit defesa defense defence defensa abertura opening apertura sistema system').split(' '),
)

function peopleIn(text: string, plain: string, names: string[]): string[] {
  const people = new Set(names.filter((name) => name.trim() && new RegExp(`\\b${foldText(name.trim()).replace(/[^a-z0-9 ]/g, '.')}\\b`).test(plain)))
  // The lowercase letter or comma before it keeps the first word of a sentence out.
  for (const [, word] of text.matchAll(/(?<=[\p{Ll}\d,)]\s)(\p{Lu}\p{Ll}{2,}(?:-\p{Lu}\p{Ll}+)?)(?![\p{L}\d])/gu)) {
    if (!foldText(word).split('-').every((part) => CAPITALIZED.has(part))) people.add(word)
  }
  return [...people]
}
