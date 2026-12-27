import { type ChallengeTag, type Verdict } from '@chess-openings/domain'
import { moveNumberOf, sideToMove } from '../chess/notation'
import { answerOf, goalOf, readMove, squaresOf, verdictNamed } from './check'
import type { Finding } from './claims'
import type { CourseLesson } from './course'
import type { ChallengeEntry } from './read'
import { legalMoves, statusOf } from './rules'

// Writes a course of challenges as the PGN the importer reads: one chapter per challenge, named
// "<lesson> | Desafio N", the first one with what is said of the whole lesson. The answers do not
// go: the importer reads them off the board again.
export function courseToPgn(lessons: CourseLesson[]): string {
  const chapters = [...lessons].sort((a, b) => a.ordem - b.ordem).flatMap((lesson) => lesson.challenges.map((entry, i) => writeChapter(lesson, entry, i)))
  return `${chapters.join('\n\n')}\n`
}

// What the file says and the PGN has no place for, or would break it.
export function checkForPgn(entry: ChallengeEntry): Finding[] {
  const findings: Finding[] = []
  const error = (text: string) => findings.push({ level: 'error', text })
  const look = (text: string) => findings.push({ level: 'look', text })
  const misses = Object.entries(entry.erros ?? {})
  for (const text of [entry.pede, entry.acerto, ...misses.map(([, why]) => why)]) if (/[{}]|\[%/.test(text)) error(`"${text}": chaves e "[%" não cabem no PGN`)
  if (entry.fala) look('"fala" não vai para a lição: o app não tem onde mostrar')
  if (entry.tipo !== 'move' && misses.length > 0) look(`"erros" só vai para a lição num desafio "move"; aqui o app explica pelo tabuleiro`)
  if (entry.tipo === 'verdict') {
    const choices = entry.opcoes?.map(verdictNamed)
    if (choices?.includes(null)) error(`as opções "${entry.opcoes?.join('", "')}" não dizem cada uma uma coisa só: use mate, check ou stalemate`)
    else if (choices && new Set(choices).size < 2) error('são precisas duas ou três opções diferentes')
    if (!choices && statusOf(boardAsked(entry)) === 'stalemate') error('a resposta é afogamento: escreva as opções, com stalemate entre elas')
  }
  return findings
}

const boardAsked = (entry: ChallengeEntry): string => (entry.lance ? readMove(entry, entry.lance, legalMoves(entry.fen))[0]?.after : undefined) ?? entry.fen

// In an opening course (its lessons have a part) the student plays one side from start to end. A question
// that asks for no move keeps that side, whoever's turn it is, or the board would turn around in the middle.
function studentSide(lesson: CourseLesson, entry: ChallengeEntry): 'w' | 'b' {
  const plays = (one: ChallengeEntry) => one.tipo === 'move' || one.tipo === 'play'
  const shown = lesson.parte && !plays(entry) ? lesson.challenges.find(plays) : undefined
  return sideToMove((shown ?? entry).fen)
}

function writeChapter(lesson: CourseLesson, entry: ChallengeEntry, index: number): string {
  const chapter = `${lesson.titulo} | Desafio ${index + 1}`
  const tags: [string, string][] = [
    ['Event', chapter],
    ['StudyName', lesson.curso],
    ['ChapterName', chapter],
    ['Orientation', studentSide(lesson, entry) === 'w' ? 'white' : 'black'],
    ['Language', 'pt'],
  ]
  if (index === 0) {
    tags.push(['LessonKey', lesson.chave])
    if (lesson.parte) tags.push(['Part', lesson.parte])
    if (lesson.promessa) tags.push(['Promise', lesson.promessa])
    if (lesson.fica) tags.push(['Takeaway', lesson.fica])
  }
  tags.push(['SetUp', '1'], ['FEN', entry.fen], ['Challenge', entry.tipo], ...answerTags(entry))
  if (entry.acerto) tags.push(['After', oneLine(entry.acerto)])
  tags.push(['Result', '*'])

  const marks = [entry.setas?.length ? `[%cal ${entry.setas.join(',')}]` : '', entry.casas?.length ? `[%csl ${entry.casas.join(',')}]` : '']
  const question = `{${[oneLine(entry.pede), ...marks].filter(Boolean).join(' ')}}`
  return `${tags.map(([name, value]) => `[${name} "${escape(value)}"]`).join('\n')}\n\n${[question, writeMoves(entry)].filter(Boolean).join(' ')} *`
}

function answerTags(entry: ChallengeEntry): [ChallengeTag, string][] {
  switch (entry.tipo) {
    case 'move': {
      const { rule } = answerOf(entry)
      return rule ? [['Accept', rule]] : []
    }
    case 'squares': {
      const { rule, answer } = squaresOf(entry)
      return [['Accept', rule ?? answer.join(',')]]
    }
    case 'verdict': {
      const choices = entry.opcoes?.map(verdictNamed).filter((one): one is Verdict => one !== null)
      return choices ? [['Choices', choices.join(',')]] : []
    }
    case 'play':
      return [['Goal', goalOf(entry) ?? ''], ['Limit', String(entry.limite)], ...given('Rival', entry.rival), ...given('Guided', entry.guiado && '1')]
  }
}

const given = (tag: ChallengeTag, value: string | false | null | undefined): [ChallengeTag, string][] => (value ? [[tag, value]] : [])

// The move before the question, or the right moves written by hand and then the known mistakes.
function writeMoves(entry: ChallengeEntry): string {
  const legal = legalMoves(entry.fen)
  const at = `${moveNumberOf(entry.fen)}.${sideToMove(entry.fen) === 'w' ? '' : '..'}`
  const san = (written: string) => `${at} ${readMove(entry, written, legal)[0]?.san ?? written}`
  if (entry.tipo === 'verdict') return entry.lance ? san(entry.lance) : ''
  if (entry.tipo !== 'move') return ''
  const { rule, sans } = answerOf(entry)
  const right = rule ? [] : (sans ?? []).map(san)
  const wrong = Object.entries(entry.erros ?? {}).map(([move, why]) => `${san(move)} $2 {${oneLine(why)}}`)
  return [...right, ...wrong].map((move, i) => (i === 0 ? move : `(${move})`)).join(' ')
}

const oneLine = (text: string): string => text.trim().replace(/\s+/g, ' ')
const escape = (value: string): string => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
