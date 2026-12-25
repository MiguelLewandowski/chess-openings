import { Chess } from 'chess.js'
import { answerOf, readMove } from './check'
import type { Finding } from './claims'
import type { ChallengeEntry } from './read'
import { legalMoves, requestedMove, statusOf } from './rules'

// What only a whole lesson shows: a challenge may be right and still ask for nothing, because the
// one before gave the answer away. A person decides.

export interface LessonToCheck {
  name: string
  challenges: ChallengeEntry[]
  // What the student reads outside the challenges.
  texts?: string[]
  // From this lesson on, the student knows what the squares are called.
  teachesSquares?: boolean
}

const SAME_VERDICTS = 3
// Alone or in the name of a move: "f8", "Td8", "exd5".
const SQUARE_NAME = /[a-h][1-8](?![\p{L}\d])/u

export function checkLessons(lessons: LessonToCheck[]): Finding[] {
  const look = (text: string): Finding => ({ level: 'look', text })
  const findings: Finding[] = []
  const seen = new Map<string, string>()
  let knowsSquares = false
  for (const { name, challenges, texts = [], teachesSquares } of lessons) {
    knowsSquares ||= teachesSquares ?? false
    const mates = challenges.filter(asksForMate)
    const given = mates.filter(({ fen }) => legalMoves(fen).every((m) => statusOf(m.after) === 'mate' || !new Chess(m.after).inCheck()))
    if (given.length > 0) findings.push(look(`${name}: em ${given.length} de ${mates.length} mates pedidos, o mate é o único xeque`))
    const streak = longestStreak(challenges.filter(({ tipo }) => tipo === 'verdict').map(verdictOf))
    if (streak >= SAME_VERDICTS) findings.push(look(`${name}: ${streak} vereditos seguidos têm a mesma resposta`))
    const named = [...texts, ...challenges.flatMap(({ pede, fala, acerto, erros }) => [pede, fala, acerto, ...Object.values(erros ?? {})])].filter((text) => SQUARE_NAME.test(text)).length
    if (!knowsSquares && named > 0) findings.push(look(`${name}: ${named} ${named === 1 ? 'frase diz' : 'frases dizem'} nome de casa, e nenhuma lição até aqui ensinou`))
    for (const { fen, tipo, lance, where } of challenges) {
      const board = [tipo, lance, ...fen.split(' ').slice(0, 2)].join(' ')
      const before = seen.get(board)
      if (before) findings.push(look(`${where} repete a posição de ${before}`))
      else seen.set(board, where)
    }
  }
  return findings
}

function asksForMate(entry: ChallengeEntry): boolean {
  if (entry.tipo !== 'move') return false
  return (answerOf(entry).rule ?? requestedMove(entry.pede, entry.fen)?.rule) === 'mate'
}

function verdictOf(entry: ChallengeEntry): string {
  const [move] = entry.lance ? readMove(entry, entry.lance, legalMoves(entry.fen)) : []
  return statusOf(move?.after ?? entry.fen)
}

function longestStreak(values: string[]): number {
  let longest = 0
  let now = 0
  values.forEach((value, i) => {
    now = value === values[i - 1] ? now + 1 : 1
    longest = Math.max(longest, now)
  })
  return longest
}
