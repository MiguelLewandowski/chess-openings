import type { PositionStatus } from '@chess-openings/domain'
import { Chess, type Move } from 'chess.js'
import { sideToMove } from '../chess/notation'
import type { Color } from '../chess/types'
import { extractMoveTokens } from '../verify'
import { captureGain, legalMoves, PIECE_WORDS, pieceNamed, statusOf } from './rules'

// What a sentence says about the board, checked on the board: which piece stands where, where the
// king runs to, who takes, who gets in the way, which line, whether it is mate, check or stalemate.
// It reads only these patterns. A sentence with none of them is not judged, and the report counts it.

export interface Finding {
  // 'error' is wrong for sure; 'look' is for a person to decide.
  level: 'error' | 'look'
  text: string
}

export interface Scene {
  // The positions the sentence may be describing.
  boards: string[]
  // The position the claims about what happens next are about.
  now: string
  student: Color
  // The move just played, when the sentence comes after one.
  played?: Move
  // Where the accepted moves land: a request that names a line must lead there.
  landings?: string[]
  // The sentence is read at the end of a game, in a position nobody knows yet: only how it stands
  // there can be checked. Null when not even that is known.
  ended?: PositionStatus | null
  role: 'ask' | 'right' | 'wrong'
}

const W = String.raw`(?<!\p{L})`
const E = String.raw`(?!\p{L})`
const SQUARE = '[a-h][1-8]'
const COLOR = '(?:\\s+(branc[oa]|pret[oa]))?'
const word = (body: string, flags = 'iu') => new RegExp(`${W}(?:${body})${E}`, flags)

const PIECE_ON = new RegExp(`${W}(${PIECE_WORDS})${COLOR}\\s+(?:(?:que )?est(?:á|ava)\\s+)?(?:de|em|na casa|da casa)\\s+(${SQUARE})${E}`, 'giu')
const ESCAPES = new RegExp(`${W}(?:(?:foge|fugir|escapa|escapar)|rei${COLOR}[^,]*?${W}(?:sai|anda|vai|ir|volta|corre))${E}[^,]*?${W}(${SQUARE}(?:(?:,| e| ou)(?: para| por| em)? ${SQUARE})*)`, 'iu')
const TAKES = new RegExp(`${W}(ninguém|${PIECE_WORDS})${COLOR}(?:\\s+(?:de|em)\\s+(${SQUARE}))?\\s+(?:\\p{L}+\\s+){0,2}?(?:captura|toma|come|pega|capturar|tomar|pegar)${E}(?:[^,]*?${W}(?:(${PIECE_WORDS})${E}|(${SQUARE})))?`, 'iu')
const LOSES = new RegExp(`${W}(?:perde|perder|perdeu|entrega|entregou)\\s+(?:o|a|seu|sua)\\s+(${PIECE_WORDS})${E}`, 'iu')
const BLOCKS = new RegExp(`${W}(${PIECE_WORDS})${COLOR}\\s+(?:\\p{L}+\\s+){0,2}?(?:entra(?:r)? na frente|tapa(?:r)?|bloqueia(?:r)?)${E}`, 'iu')
const LINE = new RegExp(`${W}(?:(?:fileira|linha)\\s+([1-8])|(primeira|segunda|terceira|quarta|quinta|sexta|sétima|oitava|última)\\s+(?:fileira|linha)|coluna\\s+(?:do\\s+|da\\s+)?([a-h]))${E}`, 'giu')
const LEADS = word(String.raw`(?:leve|jogue|ponha|coloque|mova|avance|suba|desça|traga)${E}[^,]*?${W}(?:até|para|na|à)\s+(?:a\s+)?(?:casa da\s+)?(?:(?:fileira|linha|coluna)|\p{L}+\s+(?:fileira|linha))`)
const RANKS = ['primeira', 'segunda', 'terceira', 'quarta', 'quinta', 'sexta', 'sétima', 'oitava']
const NO = word('não|nem|ninguém|nenhum|nenhuma|sem|nunca')
const HYPOTHESIS = word('se|quando|depois|cuidado|antes|evite|quase')
const IS_MATE = word('(?:é|foi|dá|deu)\\s+(?:o\\s+)?(?:xeque-)?mate')
const IS_CHECK = word('(?:é|dá|deu|há|está em|fica em)\\s+(?:só\\s+|apenas\\s+)?xeque(?![\\s-]?mate)')
const HITS_KING = word('ataca(?:r)? o rei')
const STALEMATE = word('afog\\p{L}*')

const clausesOf = (text: string): string[] => text.split(/[.!?;:]+|,?\s+(?:mas|porém)\s+/u).map((c) => c.trim()).filter(Boolean)

export interface Reading {
  findings: Finding[]
  // How many claims the sentence makes that could be checked.
  claims: number
}

export function readClaims(text: string, scene: Scene): Reading {
  const findings: Finding[] = []
  let claims = 0
  const claim = (holds: boolean, problem: string, level: Finding['level'] = 'error') => {
    claims++
    if (!holds) findings.push({ level, text: problem })
  }
  if (scene.ended !== undefined) {
    if (scene.ended) for (const clause of clausesOf(text)) if (!HYPOTHESIS.test(clause)) readStatus(clause, scene.ended, claim)
    return { findings, claims }
  }
  const status = statusOf(scene.now)
  const next = legalMoves(scene.now)
  const about = scene.role !== 'ask'

  for (const clause of clausesOf(text)) {
    const denied = (index: number) => NO.test(clause.slice(0, index))
    const supposed = HYPOTHESIS.test(clause)

    for (const m of clause.matchAll(PIECE_ON)) {
      if (denied(m.index)) continue
      const color = colorOf(m[2])
      const stands = scene.boards.some((fen) => {
        const piece = new Chess(fen).get(m[3].toLowerCase() as Move['to'])
        return piece?.type === pieceNamed(m[1]) && (!color || piece.color === color)
      })
      claim(stands, `não há ${m[1].toLowerCase()}${m[2] ? ` ${m[2]}` : ''} em ${m[3]}`)
    }

    const escape = ESCAPES.exec(clause)
    if (escape && !supposed) {
      const no = NO.test(clause.slice(0, escape.index + escape[0].search(new RegExp(SQUARE, 'i'))))
      for (const square of escape[2].match(new RegExp(SQUARE, 'gi')) ?? []) {
        const can = next.some((m) => m.piece === 'k' && m.to === square.toLowerCase())
        claim(can !== no, no ? `o rei pode ir para ${square}` : `o rei não pode ir para ${square}`)
      }
    }

    const takes = about && !supposed ? TAKES.exec(clause) : null
    // "A sua torre toma": what the student does is not a reply.
    if (takes && !/(?<!\p{L})(sua|seu)\s*$/iu.test(clause.slice(0, takes.index)) && (!takes[2] || colorOf(takes[2]) === sideToMove(scene.now))) {
      const [found, who, , from, target, named] = takes
      const square = named ?? (/de volta/i.test(clause) ? scene.played?.to : undefined)
      const nobody = who.toLowerCase() === 'ninguém'
      const no = nobody || NO.test(clause.slice(0, takes.index + found.length))
      // "O rei captura": the reply, or the move just played.
      const taker = [...(nobody || !scene.played ? [] : [scene.played]), ...next].find((m) => m.captured && (nobody || m.piece === pieceNamed(who)) && (!from || m.from === from) && (!target || m.captured === pieceNamed(target)) && (!square || m.to === square.toLowerCase()))
      claim((taker !== undefined) !== no, no ? `${taker ? wordOf(taker.piece) : who} captura em ${taker?.to ?? ''}` : `nenhum lance de ${who.toLowerCase()} faz a captura que a frase diz`)
    }

    const loses = scene.role === 'wrong' ? LOSES.exec(clause) : null
    if (loses && !denied(loses.index)) {
      claim(next.some((m) => m.captured === pieceNamed(loses[1])), `ninguém captura ${loses[1].toLowerCase()} no lance seguinte`, 'look')
    }

    const blocks = about && !supposed ? BLOCKS.exec(clause) : null
    if (blocks) {
      const no = NO.test(clause.slice(0, blocks.index + blocks[0].length))
      const can = status === 'check' && next.some((m) => m.piece === pieceNamed(blocks[1]) && !m.captured)
      claim(can !== no, no ? `${blocks[1].toLowerCase()} pode entrar na frente` : `${blocks[1].toLowerCase()} não tem como entrar na frente do xeque`)
    }

    if (about && !supposed) {
      readStatus(clause, status, claim)
      if (scene.played?.captured) defence(clause, scene.played, next, claim)
    }

    for (const m of clause.matchAll(LINE)) {
      if (denied(m.index)) continue
      const lines = linesOf(m, scene.student)
      const on = (square: string) => lines.some((line) => square.includes(line))
      if (scene.role === 'ask' && scene.landings?.length && LEADS.test(clause)) {
        const off = scene.landings.filter((square) => !on(square))
        claim(off.length === 0, `o pedido leva à ${m[0].toLowerCase()}, mas a resposta vai para ${off.join(', ')}`)
        continue
      }
      const busy = scene.boards.some((fen) => new Chess(fen).board().flat().some((p) => p && on(p.square)))
      claim(busy, `não há nada na ${m[0].toLowerCase()}`, 'look')
    }

    const plays = /jog(?:a|ue|o)\s+(?:de|com as)\s+(brancas|pretas)/iu.exec(clause)
    if (plays) claim(colorOf(plays[1]) === scene.student, `quem joga são as ${scene.student === 'w' ? 'brancas' : 'pretas'}`)
  }

  for (const token of extractMoveTokens(text)) {
    if (token.kind === 'bare-square') continue
    const reachable = [...scene.boards, ...(about ? next.map((m) => m.after) : [])]
    claim(reachable.some((fen) => legalMoves(fen).some((m) => sameMove(m, token.san))), `${token.raw} não é um lance possível`)
  }
  return { findings, claims }
}

type Claim = (holds: boolean, problem: string) => void

function readStatus(clause: string, status: PositionStatus, claim: Claim): void {
  const said = (pattern: RegExp): boolean | null => {
    const found = pattern.exec(clause)
    // "A peça que dá xeque" says which piece, not what the move does.
    return found && !/ que $/i.test(clause.slice(0, found.index)) ? !NO.test(clause.slice(0, found.index)) : null
  }
  const mate = said(IS_MATE)
  if (mate !== null) claim((status === 'mate') === mate, mate ? 'não é mate' : 'é mate')
  const check = said(IS_CHECK) ?? said(HITS_KING)
  if (check !== null) claim((status === 'check' || status === 'mate') === check, check ? 'o rei não está em xeque' : 'o rei está em xeque')
  const stuck = said(STALEMATE)
  if (stuck !== null) claim((status === 'stalemate') === stuck, stuck ? 'não é afogamento' : 'é afogamento')
}

function defence(clause: string, played: Move, next: Move[], claim: Claim): void {
  const takenBack = next.some((m) => m.captured && m.to === played.to)
  const guarded = word('defendid[oa]|protegid[oa]').exec(clause)
  if (guarded) {
    const no = NO.test(clause.slice(0, guarded.index))
    claim(takenBack !== no, no ? `alguém captura de volta em ${played.to}` : `ninguém captura de volta em ${played.to}`)
  } else if (/de graça|sem defesa|indefes/i.test(clause) && !NO.test(clause.replace(/sem defesa/i, ''))) {
    claim(!takenBack && captureGain(played) > 0, `não é de graça: alguém captura de volta em ${played.to}`)
  }
}

const colorOf = (text: string | undefined): Color | null => (!text ? null : /^branc/i.test(text) ? 'w' : 'b')

function wordOf(piece: string): string {
  return PIECE_WORDS.split('|').find((name) => pieceNamed(name) === piece) ?? piece
}

// Black counts the ranks from the other side: both readings pass.
function linesOf([, digit, ordinal, file]: RegExpMatchArray, student: Color): string[] {
  if (file) return [file.toLowerCase()]
  if (digit) return [digit]
  if (/última/i.test(ordinal)) return ['1', '8']
  const rank = RANKS.indexOf(ordinal.toLowerCase()) + 1
  return student === 'w' ? [String(rank)] : [String(rank), String(9 - rank)]
}

function sameMove(move: Move, san: string): boolean {
  const bare = move.san.replace(/[+#]$/, '')
  // "Td8" where two rooks can go: a text may leave out which one.
  return bare === san || (san.length === 3 && san[0] === bare[0] && move.to === san.slice(1) && /^[KQRBN]/.test(san)) || (san.length === 4 && san[1] === 'x' && san[0] === bare[0] && bare.includes('x') && move.to === san.slice(2))
}
