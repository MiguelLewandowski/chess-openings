import { CHALLENGE_MAX_SQUARES, CHALLENGE_MAX_WORDS, PLAY_GOALS, PLAY_MAX_MOVES, PLAY_RIVALS, VERDICTS, type MoveRule, type PlayGoal, type SquareRule, type Verdict } from '@chess-openings/domain'
import { followArrow } from '@chess-openings/domain/play/arrow'
import { Chess, type Move } from 'chess.js'
import { isSquare, materialFor } from '../chess/facts'
import { formatLine, sanFromPt, sanToPt, sideToMove } from '../chess/notation'
import { worthOf } from '../reasons'
import { studentCp, type Engine, type EngineLine } from '../sources/engine'
import { MAX_TABLEBASE_PIECES, pieceCount, type Outcome, type Tablebase, type TablebaseResult } from '../sources/tablebase'
import { readClaims, type Finding, type Scene } from './claims'
import type { ChallengeEntry } from './read'
import { captureGain, legalMoves, moveRule, obeys, requestedMove, requestedSquares, squareRule, squaresBy, statusOf } from './rules'

// Checks the challenges of a course before they are imported: every accepted move does what was
// asked and gives nothing away, no move that does it was left out, and what the sentences say is on
// the board.

// Null where nobody was asked or nobody knew.
export interface Evidence {
  // The best moves of the position, then the others the challenge depends on.
  lines: EngineLine[] | null
  solved: TablebaseResult | null
}

export interface ChallengeReport {
  where: string
  findings: Finding[]
  sentences: number
  // The sentences with nothing the program knows how to check.
  unread: string[]
}

const error = (text: string): Finding => ({ level: 'error', text })
const look = (text: string): Finding => ({ level: 'look', text })
const pt = (moves: Move[]): string => moves.map((m) => sanToPt(m.san)).join(', ')

const MATE_RULE = 'mate'
// A move that settles this many pawns down, with this much worse an evaluation, lost material.
const LOST_PIECE = 2
const LOST_PIECE_CP = 150
const LOST_PAWN_CP = 80
// So far behind the best move, a right answer teaches the wrong thing, whatever happens to the
// material. Between the two the depth of the engine decides, so a person does.
const TOO_FAR_BEHIND_CP = 200
const FAR_BEHIND_CP = 150
const WINNING_CP = 300
const LEVEL_CP = 100
const MATE_CP = 9_000
// Two moves this close are as good for someone who is starting.
const AS_GOOD_CP = 30
const SETTLED_PLIES = 8
// A mate this short is one the student may well have seen.
const SHORT_MATE = 3
// A defence that is mated by force within these moves defends nothing.
const MATED_IN = 6
const VALUE: Record<Outcome, number> = { win: 1, draw: 0, loss: -1 }
const RESULT: Record<Outcome, string> = { win: 'vitória', draw: 'empate', loss: 'derrota' }

// --- What is asked of the engine and of the tablebase ------------------------------------------

export function boardProblem(fen: string): string | null {
  try {
    const chess = new Chess(fen)
    const waiting = chess.turn() === 'w' ? 'b' : 'w'
    return chess.isAttacked(chess.findPiece({ type: 'k', color: waiting })[0], chess.turn()) ? 'o rei de quem não joga está em xeque' : null
  } catch (problem) {
    return problem instanceof Error ? problem.message : String(problem)
  }
}

// A mate is a mate: the board alone settles it. The moves called a mistake still need the engine.
const needsEvidence = (entry: ChallengeEntry): boolean => needsJudge(entry) || (entry.tipo === 'move' && Object.keys(entry.erros ?? {}).length > 0)

function needsJudge(entry: ChallengeEntry): boolean {
  if (entry.tipo === 'play') return true
  if (entry.tipo !== 'move') return false
  const { rule } = answerOf(entry)
  return (rule ?? requestedMove(entry.pede, entry.fen)?.rule) !== MATE_RULE
}

export async function gatherEvidence(entries: ChallengeEntry[], engine: Engine | null, tablebase: Tablebase | null): Promise<Map<ChallengeEntry, Evidence>> {
  const asked = entries.filter((entry) => !boardProblem(entry.fen) && needsEvidence(entry))
  const evidence = new Map(asked.map((entry): [ChallengeEntry, Evidence] => [entry, { lines: null, solved: null }]))
  // The engine takes milliseconds and the tablebase a second, so it only answers what is still in doubt.
  for (const [entry, found] of evidence) {
    if (engine) found.lines = await weigh(entry, engine)
    if (tablebase && pieceCount(entry.fen) <= MAX_TABLEBASE_PIECES && !isSettled(entry, found.lines)) found.solved = await tablebase.probe(entry.fen)
  }
  return evidence
}

// The engine saw the mate, whatever the student plays among the right answers: no result is in doubt.
function isSettled(entry: ChallengeEntry, lines: EngineLine[] | null): boolean {
  const student = sideToMove(entry.fen)
  const mates = (line: EngineLine) => (studentCp(line, student) ?? 0) >= MATE_CP
  if (entry.tipo === 'play') return lines?.[0]?.mate !== undefined && lines[0].mate !== null && mates(lines[0]) && Math.abs(lines[0].mate) <= (entry.limite ?? 0)
  const moves = acceptedOf(entry)
  return moves.length > 0 && moves.every((m) => statusOf(m.after) === 'mate' || lines?.some((l) => l.san[0] === m.san && mates(l)))
}

export function acceptedOf(entry: ChallengeEntry): Move[] {
  const { rule, sans } = answerOf(entry)
  const legal = legalMoves(entry.fen)
  return sans ? resolve(entry, sans, 'aceita', legal, []) : legal.filter((m) => rule !== null && obeys(rule, m))
}

const BEST_LINES = 5

// The engine looks at the few moves that matter, not at all of them: 150 challenges in a minute.
async function weigh(entry: ChallengeEntry, engine: Engine): Promise<EngineLine[] | null> {
  const { rule } = answerOf(entry)
  const asked = requestedMove(entry.pede, entry.fen)
  // Without a rule, what may have been left out is another move as good as the accepted ones.
  const lines = (await engine.analyse(entry.fen, entry.tipo === 'play' || rule || asked ? 1 : BEST_LINES))?.lines
  if (!lines || entry.tipo === 'play') return lines ?? null
  const accepted = acceptedOf(entry).map((m) => m.san)
  const mistakes = resolve(entry, Object.keys(entry.erros ?? {}), 'erros', legalMoves(entry.fen), []).map((m) => m.san)
  for (const move of legalMoves(entry.fen)) {
    const matters = accepted.includes(move.san) || mistakes.includes(move.san) || (rule !== null && obeys(rule, move)) || asked?.obeys(move)
    if (!matters || lines.some((l) => l.san[0] === move.san) || statusOf(move.after) === 'mate') continue
    const reply = new Chess(move.after).isGameOver() ? { san: [], cp: 0, mate: null } : (await engine.analyse(move.after, 1))?.lines[0]
    // Counted from before the move, as the other lines are.
    const mate = reply?.mate && Math.sign(reply.mate) === (move.color === 'w' ? 1 : -1) ? reply.mate + Math.sign(reply.mate) : (reply?.mate ?? null)
    if (reply) lines.push({ ...reply, mate, san: [move.san, ...reply.san] })
  }
  return lines
}

// --- One challenge ------------------------------------------------------------------------------

export function checkChallenge(entry: ChallengeEntry, evidence: Evidence = { lines: null, solved: null }): ChallengeReport {
  const report: ChallengeReport = { where: entry.where, findings: [], sentences: 0, unread: [] }
  const problem = boardProblem(entry.fen)
  if (problem) {
    report.findings.push(error(`posição impossível: ${problem}`))
    return report
  }
  if (entry.unknown.length > 0) report.findings.push(look(`campos que não conheço e não conferi: ${entry.unknown.join(', ')}`))
  const side = entry.vez?.trim().toLowerCase()
  if (side && /^(w|b|white|black|brancas?|pretas?)$/.test(side) && (/^(w|white|branc)/.test(side) ? 'w' : 'b') !== sideToMove(entry.fen)) {
    report.findings.push(error(`"vez" diz ${entry.vez}, mas na posição quem joga são as ${sideToMove(entry.fen) === 'w' ? 'brancas' : 'pretas'}`))
  }
  for (const [name, text] of Object.entries({ pede: entry.pede, fala: entry.fala, acerto: entry.acerto, ...entry.erros })) {
    const words = text.split(/\s+/).filter(Boolean).length
    if (words > CHALLENGE_MAX_WORDS) report.findings.push(error(`"${name}" tem ${words} palavras (o limite é ${CHALLENGE_MAX_WORDS})`))
  }
  if (entry.guiado && entry.tipo !== 'play') report.findings.push(error(`"guiado" só vale para "play"`))
  if (entry.tipo === 'move') checkMove(entry, evidence, report)
  else if (entry.tipo === 'squares') checkSquares(entry, report)
  else if (entry.tipo === 'verdict') checkVerdict(entry, report)
  else checkPlay(entry, evidence, report)
  return report
}

// A rule, or the moves by hand; the app's own JSON has the rule and the moves it gave.
export function answerOf(entry: ChallengeEntry): { rule: MoveRule | null; sans: string[] | null } {
  const written = entry.aceita?.map((one) => one.trim()).filter(Boolean) ?? []
  const inList = written.length === 1 ? moveRule(written[0]) : null
  return { rule: entry.regra ? moveRule(entry.regra) : inList, sans: inList || written.length === 0 ? null : written }
}

function checkMove(entry: ChallengeEntry, evidence: Evidence, report: ChallengeReport): void {
  const { findings } = report
  const legal = legalMoves(entry.fen)
  const { rule, sans } = answerOf(entry)
  if (entry.regra && !rule) findings.push(error(`a regra "${entry.regra}" não existe`))
  if (!rule && !sans) {
    findings.push(error('falta a resposta: uma regra ou os lances certos'))
    return
  }
  const accepted = sans ? resolve(entry, sans, 'aceita', legal, findings) : legal.filter((m) => obeys(rule!, m))
  if (accepted.length === 0) findings.push(error(rule ? `nenhum lance cumpre a regra "${rule}"` : 'nenhum lance certo é possível'))
  else if (accepted.length === legal.length) findings.push(error('todo lance possível está certo: não há o que escolher'))

  const asked = requestedMove(entry.pede, entry.fen)
  const judge = judgeOf(entry.fen, evidence)
  for (const move of accepted) {
    if (rule && !obeys(rule, move)) findings.push(error(`aceita ${sanToPt(move.san)}, que não cumpre a regra "${rule}"`))
    else if (asked && !asked.obeys(move)) findings.push(error(`aceita ${sanToPt(move.san)}, que não faz o que o pedido diz ("${asked.what}")`))
    const harm = judge(move)
    if (harm) findings.push({ ...harm, text: `aceita ${sanToPt(move.san)}, mas ${harm.text}` })
  }
  const best = evidence.lines?.[0]
  const behind = accepted.filter((m) => winsFarBehind(m, evidence) && !judge(m))
  if (best && behind.length > 0) findings.push(look(`aceita ${pt(behind)}: ganha, mas fica longe do melhor (${sanToPt(best.san[0])})`))

  const others = legal.filter((m) => !accepted.includes(m))
  if (rule || asked) {
    // The request may be looser than the rule: "capture" with "safe-capture". A move that does what
    // was asked and gives nothing away is right for the person who reads only the request.
    const forgotten = others.filter((m) => (rule !== null && obeys(rule, m)) || asked?.obeys(m)).filter((m) => judge(m)?.level !== 'error')
    const sure = !needsJudge(entry) || evidence.lines !== null
    if (forgotten.length > 0) findings.push({ level: sure ? 'error' : 'look', text: `ficou de fora ${pt(forgotten)}, que também faz o que o pedido diz ("${asked?.what ?? rule}")` })
  } else {
    const asGood = others.filter((m) => isAsGood(m, accepted, evidence, sideToMove(entry.fen)) && !judge(m))
    if (asGood.length > 0) findings.push(look(`o programa não entendeu o pedido como regra, e estes lances são tão bons quanto os aceitos: ${pt(asGood)}`))
  }
  if (needsJudge(entry) && !evidence.lines) findings.push(look('sem resposta do motor: não conferi se os lances aceitos perdem material'))

  const boards = [entry.fen, ...accepted.map((m) => m.after)]
  const student = sideToMove(entry.fen)
  const landings = accepted.map((m) => m.to)
  for (const text of [entry.pede, entry.fala]) say(report, text, 'pedido', { boards, now: entry.fen, student, landings, role: 'ask' })
  // One sentence for every right answer: it has to be true after each of them.
  for (const move of accepted) say(report, entry.acerto, `acerto${accepted.length > 1 ? ` (depois de ${sanToPt(move.san)})` : ''}`, after(move, 'right'))
  for (const [san, text] of Object.entries(entry.erros ?? {})) {
    const [move] = resolve(entry, [san], 'erros', legal, findings)
    if (!move) continue
    if (!text.trim()) findings.push(error(`falta dizer por que ${sanToPt(move.san)} é erro`))
    if (accepted.includes(move)) findings.push(error(`${sanToPt(move.san)} está em "erros", mas é aceito`))
    const unfair = accepted.includes(move) ? null : unfairMistake(move, text, accepted, evidence, rule !== null || asked !== null)
    if (unfair) findings.push(unfair)
    say(report, text, `erro ${sanToPt(move.san)}`, after(move, 'wrong'))
    if (statusOf(move.after) === 'stalemate' && !/afog|empat|sem lance/i.test(text)) findings.push(look(`${sanToPt(move.san)} afoga o rei, e a frase não diz`))
  }
}

const after = (move: Move, role: Scene['role']): Scene => ({ boards: [move.before, move.after], now: move.after, student: move.color, played: move, role })

function resolve(entry: ChallengeEntry, sans: string[], field: string, legal: Move[], findings: Finding[]): Move[] {
  const moves = sans.map((san) => {
    const [move, another] = readMove(entry, san, legal)
    if (!move) findings.push(error(`"${san}", em "${field}", não é um lance possível${entry.notation ? ` (o arquivo está com as letras do ${entry.notation === 'pt' ? 'português' : 'inglês'})` : ''}`))
    if (another) findings.push(look(`"${san}", em "${field}", foi lido como ${sanToPt(move.san)}, mas também pode ser ${sanToPt(another.san)}`))
    return move
  })
  return [...new Set(moves.filter((m) => m !== undefined))]
}

// The move a person wrote, in the letters of the file. Two of them when "Rd7" is both a king's
// move and a rook's, and nothing in the file says which.
export function readMove({ notation }: Pick<ChallengeEntry, 'notation'>, san: string, legal: Move[]): Move[] {
  const bare = (text: string) => text.trim().replace(/[+#!?]+$/, '')
  const find = (text: string) => legal.find((m) => bare(m.san) === bare(text))
  const readings = [notation === 'pt' ? undefined : find(san), notation === 'en' ? undefined : find(sanFromPt(san.trim()))]
  return [...new Set(readings.filter((m) => m !== undefined))]
}

// A rule, or the squares by hand; "answer" is what the student has to touch.
export function squaresOf(entry: ChallengeEntry): { rule: SquareRule | null; listed: string[] | null; answer: string[] } {
  const written = entry.aceita?.map((one) => one.trim()).filter(Boolean) ?? []
  const inList = written.length === 1 ? squareRule(written[0]) : null
  const rule = entry.regra ? squareRule(entry.regra) : inList
  const listed = inList || written.length === 0 ? null : written.flatMap((one) => one.split(',').map((s) => s.trim()))
  return { rule, listed, answer: listed ?? (rule ? squaresBy(rule, entry.fen) : []) }
}

function checkSquares(entry: ChallengeEntry, report: ChallengeReport): void {
  const { findings } = report
  const { rule, listed, answer } = squaresOf(entry)
  if (entry.regra && !rule) findings.push(error(`a regra "${entry.regra}" não existe`))
  const wrong = listed?.filter((one) => !isSquare(one)) ?? []
  if (wrong.length > 0) findings.push(error(`"${wrong.join(', ')}" não é regra nem casa`))
  if (answer.length === 0) findings.push(error(rule ? `nenhuma casa cumpre a regra "${rule}"` : 'falta a resposta: uma regra ou as casas'))
  if (answer.length > CHALLENGE_MAX_SQUARES) findings.push(error(`a resposta tem ${answer.length} casas (o limite é ${CHALLENGE_MAX_SQUARES})`))

  const byRule = rule && listed ? { what: `a regra "${rule}"`, squares: squaresBy(rule, entry.fen) } : null
  const byWords = requestedSquares(entry.pede, entry.fen)
  for (const truth of [byRule, byWords]) {
    if (!truth) continue
    const missing = truth.squares.filter((s) => !answer.includes(s))
    const extra = answer.filter((s) => !truth.squares.includes(s))
    if (missing.length > 0) findings.push(error(`ficou de fora ${missing.join(', ')} (${truth.what})`))
    if (extra.length > 0) findings.push(error(`aceita ${extra.join(', ')}, que não entra em ${truth.what}`))
  }
  if (!rule && !byWords) findings.push(look(`casas escritas à mão, e o programa não entendeu o pedido: confira ${answer.join(', ')}`))
  sayAll(entry, report, entry.fen, [entry.fen])
}

const VERDICT_WORDS: [RegExp, string[]][] = [
  [/afog|stalemate|empat/i, ['stalemate']],
  [/não é (xeque-)?mate/i, ['check', 'stalemate']],
  [/só|check|apenas/i, ['check']],
  [/mate/i, ['mate']],
  [/xeque/i, ['check']],
]

const meanings = (text: string): string[] | null => VERDICT_WORDS.find(([words]) => words.test(text))?.[1] ?? null

// "É só xeque", as the app names it. Null for words that do not say one thing.
export function verdictNamed(text: string): Verdict | null {
  const meaning = meanings(text)
  return meaning?.length === 1 ? (VERDICTS.find((one) => one === meaning[0]) ?? null) : null
}

function checkVerdict(entry: ChallengeEntry, report: ChallengeReport): void {
  const { findings } = report
  const [move] = entry.lance ? resolve(entry, [entry.lance], 'lance', legalMoves(entry.fen), findings) : []
  const now = move?.after ?? entry.fen
  const status = statusOf(now)
  if (status === 'quiet') findings.push(error('pergunta se é mate, mas a posição não tem xeque nem afogamento'))
  const claimed = entry.resposta ?? entry.aceita?.[0]
  if (claimed) {
    const meaning = meanings(claimed)
    if (!meaning) findings.push(look(`não entendi a resposta "${claimed}"`))
    else if (!meaning.includes(status)) findings.push(error(`a resposta escrita é "${claimed}", mas a posição é ${STATUS_NAME[status]}`))
  }
  if (entry.opcoes && status !== 'quiet' && !entry.opcoes.some((choice) => meanings(choice)?.includes(status))) findings.push(error(`a resposta certa (${STATUS_NAME[status]}) não está nas opções`))
  sayAll(entry, report, now, [entry.fen, now], move)
}

const STATUS_NAME = { mate: 'mate', check: 'só xeque', stalemate: 'afogamento', quiet: 'nem xeque nem afogamento' }

export const goalOf = (entry: ChallengeEntry): PlayGoal | null => PLAY_GOALS.find((one) => one === (entry.meta ?? entry.aceita?.[0])?.trim()) ?? null

function checkPlay(entry: ChallengeEntry, { lines, solved }: Evidence, report: ChallengeReport): void {
  const { findings } = report
  const student = sideToMove(entry.fen)
  const goal = goalOf(entry)
  if (!goal) findings.push(error(`a meta "${entry.meta ?? entry.aceita?.[0] ?? ''}" não existe: use ${PLAY_GOALS.join(', ')}`))
  if (entry.rival && !PLAY_RIVALS.some((one) => one === entry.rival)) findings.push(error(`o rival "${entry.rival}" não existe: use ${PLAY_RIVALS.join(', ')}`))
  const limit = entry.limite ?? 0
  if (!Number.isInteger(limit) || limit < 1 || limit > PLAY_MAX_MOVES) findings.push(error(`"limite" precisa ser um número de 1 a ${PLAY_MAX_MOVES}`))
  const spoken = /(\d+)\s+(?:lances|jogadas)/i.exec(entry.pede)
  if (spoken && Number(spoken[1]) !== limit) findings.push(error(`o pedido diz ${spoken[1]} lances, e o limite é ${limit}`))
  const chess = new Chess(entry.fen)
  const atOnce = entry.rival === 'defends' && goal ? legalMoves(entry.fen).find((m) => reaches(goal, m)) : undefined
  if (atOnce) findings.push(error(`a partida contra quem se defende acaba em um lance: ${sanToPt(atOnce.san)}`))
  if (chess.isGameOver()) findings.push(error('a partida começa acabada'))
  else if (goal && limit > 0) {
    const lost = ARROW_DRAWS.filter((luck) => followArrow({ goal, rival: PLAY_RIVALS.find((one) => one === entry.rival) ?? 'random' }, entry.fen, limit, luck()) === null).length
    if (lost > 0) findings.push((entry.guiado ? error : look)(`a seta não leva à meta em ${limit} lances: falhou em ${lost} de ${ARROW_DRAWS.length} partidas`))
  }

  const pieces = chess.board().flat().filter((p) => p !== null)
  if (goal === 'promote') {
    const steps = pieces.filter((p) => p.type === 'p' && p.color === student).map((p) => stepsToQueen(p.square, student))
    if (steps.length === 0) findings.push(error('a meta é promover, mas o aluno não tem peão'))
    else if (Math.min(...steps) > limit) findings.push(error(`o peão precisa de ${Math.min(...steps)} lances, e o limite é ${limit}`))
  }
  if (goal === 'capture-all') {
    const targets = pieces.filter((p) => p.color !== student && p.type !== 'k').length
    if (targets === 0) findings.push(error('a meta é capturar tudo, mas não há o que capturar'))
    else if (targets > limit) findings.push(error(`são ${targets} peças para capturar, e o limite é ${limit}`))
  }
  if (goal === 'mate') {
    const cp = studentCp(lines?.[0], student)
    const mates = solved?.moves.flatMap((m) => (m.outcome === 'win' && m.mate !== null ? [Math.ceil(m.mate / 2) + 1] : [])) ?? []
    const best = legalMoves(entry.fen).some((m) => m.san.endsWith('#')) ? 1 : mates.length > 0 ? Math.min(...mates) : null
    if (solved?.outcome && solved.outcome !== 'win') findings.push(error(`a meta é o mate, mas a posição é ${RESULT[solved.outcome]} com o melhor jogo`))
    else if (!solved?.outcome && cp === null) findings.push(look('sem resposta do motor: não conferi se dá para ganhar'))
    else if (!solved?.outcome && cp !== null && cp < WINNING_CP) findings.push(look(`a meta é o mate, mas a vantagem é pequena (${(cp / 100).toFixed(1)})`))
    else if (best !== null && best > limit) findings.push(look(`contra a melhor defesa o mate leva ${best} lances, e o limite é ${limit}`))
  }
  // What is said at the end is about the end, and not about the position the game starts from.
  sayAll({ ...entry, acerto: '' }, report, entry.fen, [entry.fen])
  say(report, entry.acerto, 'acerto', { boards: [], now: entry.fen, student, role: 'right', ended: goal === 'mate' ? 'mate' : null })
}

function reaches(goal: PlayGoal, move: Move): boolean {
  if (goal === 'mate') return statusOf(move.after) === 'mate'
  if (goal === 'promote') return move.promotion === 'q'
  return new Chess(move.after).board().flat().every((p) => !p || p.color === move.color || p.type === 'k')
}

// The rival's luck in the games that try the arrow: the first answer, the last, and one mixed.
const ARROW_DRAWS = [() => () => 0, () => () => 0.999, () => dice(7919)]

function dice(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

function stepsToQueen(square: string, color: 'w' | 'b'): number {
  const left = color === 'w' ? 8 - Number(square[1]) : Number(square[1]) - 1
  return left === 6 ? 5 : left
}

// --- Sentences ----------------------------------------------------------------------------------

function sayAll(entry: ChallengeEntry, report: ChallengeReport, now: string, boards: string[], played?: Move): void {
  const student = sideToMove(entry.fen)
  for (const text of [entry.pede, entry.fala]) say(report, text, 'pedido', { boards, now, student, role: 'ask' })
  say(report, entry.acerto, 'acerto', { boards, now, student, played, role: 'right' })
  for (const [answer, text] of Object.entries(entry.erros ?? {})) {
    // Here the key is a square or an answer, and the sentence is still about the same board.
    if (entry.tipo === 'squares' && isSquare(answer) && entry.aceita?.includes(answer)) report.findings.push(error(`${answer} está em "erros", mas é aceita`))
    say(report, text, `erro ${answer}`, { boards, now, student, played, role: 'right' })
  }
}

function say(report: ChallengeReport, text: string, name: string, scene: Scene): void {
  if (!text) return
  const { findings, claims } = readClaims(text, scene)
  report.sentences++
  if (claims === 0) report.unread.push(`${name}: ${text}`)
  report.findings.push(...findings.map((f) => ({ ...f, text: `${name}: "${text}": ${f.text}` })))
}

// --- What a move costs --------------------------------------------------------------------------

function judgeOf(fen: string, { lines, solved }: Evidence): (move: Move) => Finding | null {
  const student = sideToMove(fen)
  const best = studentCp(lines?.[0], student)
  return (move) => {
    if (statusOf(move.after) === 'mate') return null
    const outcome = solved?.moves.find((m) => m.san === move.san)?.outcome
    if (outcome && solved?.outcome && VALUE[outcome] < VALUE[solved.outcome]) return error(`a posição era ${RESULT[solved.outcome]} e vira ${RESULT[outcome]}`)
    const line = lines?.find((l) => l.san[0] === move.san)
    const cp = studentCp(line, student)
    if (!line || cp === null || best === null || cp >= MATE_CP) return null
    const played = formatLine(fen, line.san.slice(0, 4))
    if (cp <= -MATE_CP && best > -MATE_CP) return error(`leva mate: ${played}`)
    if (cp <= -MATE_CP && line.mate !== null && Math.abs(line.mate) <= MATED_IN) return error(`leva mate em ${Math.abs(line.mate)}, e nenhum lance evita: ${played}`)
    const swing = settledSwing(fen, line.san)
    if (swing <= -LOST_PIECE && best - cp >= LOST_PIECE_CP) return error(`perde material: ${played}`)
    if (!outcome && best >= WINNING_CP && cp < LEVEL_CP) return error(`joga a vantagem fora: ${played}`)
    // In a position already lost the evaluation hardly moves, and the piece is given away all the same.
    if (givenAway(move) >= LOST_PIECE && best - cp >= LOST_PAWN_CP) return error(`entrega a peça: ${played}`)
    if (best - cp >= FAR_BEHIND_CP && cp < WINNING_CP) return (best - cp >= TOO_FAR_BEHIND_CP ? error : look)(`fica ${((best - cp) / 100).toFixed(1).replace('.', ',')} abaixo do melhor (${sanToPt(lines![0].san[0])}): ${played}`)
    if (swing === -1 && best - cp >= LOST_PAWN_CP) return look(`perde um peão: ${played}`)
    return null
  }
}

// What the other side wins by taking the piece that moved, less what the move took.
function givenAway(move: Move): number {
  const taken = legalMoves(move.after).filter((m) => m.to === move.to && m.captured)
  return Math.max(0, ...taken.map(captureGain)) - (move.captured ? worthOf(move.captured) : 0)
}

function winsFarBehind(move: Move, { lines }: Evidence): boolean {
  const best = studentCp(lines?.[0], move.color)
  const cp = studentCp(lines?.find((l) => l.san[0] === move.san), move.color)
  return best !== null && cp !== null && cp >= WINNING_CP && best - cp >= FAR_BEHIND_CP
}

const ADMITS = /também (?:ganha|vence|vale|serve|dá|é mate)|ainda (?:ganha|vence)|demora|mais (?:devagar|lent[oa]|long[oa])|(?:works|wins|mates|is mate)(?: in a real game)? too|also (?:wins|works|mates)|still wins|takes longer|slower/i

// A move called a mistake that is as good as the right one. `named`: the request says what kind of
// move it wants, and one of another kind is only unfair when it mates.
function unfairMistake(move: Move, text: string, accepted: Move[], { lines }: Evidence, named: boolean): Finding | null {
  const student = move.color
  const lineOf = (san: string) => lines?.find((l) => l.san[0] === san)
  const line = lineOf(move.san)
  const cp = studentCp(line, student)
  if (!line || cp === null || statusOf(move.after) === 'mate' || ADMITS.test(text)) return null
  const san = sanToPt(move.san)
  const mateIn = cp >= MATE_CP && line.mate !== null ? Math.abs(line.mate) : null
  const worst = Math.min(...accepted.map((m) => (statusOf(m.after) === 'mate' ? Infinity : (studentCp(lineOf(m.san), student) ?? Infinity))))
  if (mateIn !== null && mateIn <= SHORT_MATE) {
    const slower = `${san} está em "erros", mas dá mate em ${mateIn}`
    return worst >= cp ? look(`${slower}: a frase precisa dizer que também ganha, só que demora mais`) : error(slower)
  }
  // In a lost position every move looks alike to the engine, and a piece given away is a mistake.
  if (named || worst === Infinity || cp <= -WINNING_CP || givenAway(move) >= LOST_PIECE) return null
  // In a won one too: giving back a little still wins, so a person decides.
  if (cp >= WINNING_CP) return look(`${san} está em "erros", mas também ganha: a frase precisa dizer isso`)
  return cp >= worst - AS_GOOD_CP ? error(`${san} está em "erros", mas é tão bom quanto o que é aceito`) : null
}

// The material the line leaves the student, in pawns, at the last moment with no capture pending.
function settledSwing(fen: string, line: string[]): number {
  const student = sideToMove(fen)
  const start = materialFor(fen, student)
  const chess = new Chess(fen)
  let settled = 0
  const plies = line.slice(0, SETTLED_PLIES + 1)
  for (let i = 0; i < Math.min(plies.length, SETTLED_PLIES); i++) {
    chess.move(plies[i])
    if (!plies[i + 1]?.includes('x')) settled = materialFor(chess.fen(), student) - start
  }
  return settled
}

function isAsGood(move: Move, accepted: Move[], { lines, solved }: Evidence, student: 'w' | 'b'): boolean {
  const cpOf = (san: string) => studentCp(lines?.find((l) => l.san[0] === san), student)
  const cp = cpOf(move.san)
  const worst = Math.min(...accepted.map((m) => cpOf(m.san) ?? Infinity))
  if (cp === null || !Number.isFinite(worst) || cp < worst - AS_GOOD_CP) return false
  const outcomeOf = (san: string) => solved?.moves.find((m) => m.san === san)?.outcome
  return !solved || accepted.every((m) => outcomeOf(m.san) === outcomeOf(move.san))
}

