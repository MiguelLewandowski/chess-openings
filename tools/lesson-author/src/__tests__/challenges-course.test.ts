import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { acceptedOf, checkChallenge, goalOf, readMove, squaresOf, verdictNamed } from '../challenges/check'
import { checkCourse, readLesson } from '../challenges/course'
import { checkForPgn, courseToPgn } from '../challenges/pgn'
import { readChallenges, type ChallengeEntry } from '../challenges/read'
import { legalMoves } from '../challenges/rules'

const FOLDER = fileURLToPath(new URL('./fixtures/curso-de-desafios/', import.meta.url))
// Read back by the real importer in apps/api/test/challenges.e2e-spec.ts.
const IMPORTED = '../../../../apps/api/test/fixtures/curso-de-desafios'

const files = readdirSync(FOLDER).map((name) => ({ name, raw: JSON.parse(readFileSync(FOLDER + name, 'utf8')) as Record<string, unknown> }))
const example = files.map(({ name, raw }) => readLesson(raw, name))
const lesson = (changes: object = {}, file = 'a.json') => readLesson({ ...files[0].raw, ...changes }, file)
const texts = (findings: { level: string; text: string }[], level: string) => findings.filter((f) => f.level === level).map((f) => f.text)

// What the check worked out for a challenge, in the names the importer keeps.
function answers(entry: ChallengeEntry): object {
  const san = (written: string) => readMove(entry, written, legalMoves(entry.fen))[0].san
  switch (entry.tipo) {
    case 'move':
      return { accept: acceptedOf(entry).map((m) => m.san).sort(), misses: Object.fromEntries(Object.entries(entry.erros ?? {}).map(([move, why]) => [san(move), why])) }
    case 'squares':
      return { squares: [...squaresOf(entry).answer].sort() }
    case 'verdict':
      return { move: entry.lance ? san(entry.lance) : null, choices: entry.opcoes?.map(verdictNamed) ?? ['mate', 'check'] }
    case 'play':
      return { goal: goalOf(entry), limit: entry.limite, rival: entry.rival, ...(entry.guiado && { guided: true }) }
  }
}

describe('a folder of lessons', () => {
  it('has the four kinds in the example, and no error', () => {
    const entries = example.flatMap((one) => one.challenges)
    expect(new Set(entries.map((entry) => entry.tipo))).toEqual(new Set(['move', 'verdict', 'squares', 'play']))
    expect(entries.flatMap((entry) => [...checkChallenge(entry).findings, ...checkForPgn(entry)]).filter((f) => f.level === 'error')).toEqual([])
    expect(checkCourse(example, true)).toEqual([])
  }, 30_000)

  it('becomes the PGN the importer reads, with the answers the check worked out', async () => {
    await expect(courseToPgn(example)).toMatchFileSnapshot(`${IMPORTED}.pgn`)
    const all = example.flatMap((one) => one.challenges.map((entry) => ({ lesson: one.titulo, kind: entry.tipo, fen: entry.fen, ...answers(entry) })))
    await expect(`${JSON.stringify(all, null, 2)}\n`).toMatchFileSnapshot(`${IMPORTED}.respostas.json`)
  })

  it('writes the lessons in their order, whatever the order of the files', () => {
    expect(courseToPgn([...example].reverse())).toBe(courseToPgn(example))
  })
})

describe('the side the board is seen from', () => {
  const sides = (written: string) => [...written.matchAll(/\[Orientation "(\w+)"\]/g)].map((m) => m[1])
  const tap = { tipo: 'squares', fen: 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2', pede: 'Toque no peão que só o rei defende.', aceita: ['f7'] }
  const move = { tipo: 'move', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', pede: 'Mire f7 com o bispo.', aceita: ['Bc4'] }

  it('stays the same through a lesson of an opening course when a question asks for no move, whoever is to play', () => {
    expect(sides(courseToPgn([lesson({ parte: 'start', desafios: [tap, move, tap] })]))).toEqual(['white', 'white', 'white'])
  })

  it('is the side to move in every other lesson, and when nothing in the lesson is played', () => {
    expect(sides(courseToPgn([lesson({ desafios: [tap, move] })]))).toEqual(['black', 'white'])
    expect(sides(courseToPgn([lesson({ parte: 'start', desafios: [tap] })]))).toEqual(['black'])
  })
})

describe('the part of an opening course', () => {
  it('goes on the first challenge of the lesson', () => {
    const written = courseToPgn([lesson({ parte: 'start' })])
    expect(written.split('[Part "start"]')).toHaveLength(2)
    expect(written.indexOf('[Part')).toBeLessThan(written.indexOf('| Desafio 2'))
    expect(() => lesson({ parte: 'abertura' })).toThrow('parte')
  })
})

describe('what a course cannot have', () => {
  const errors = (lessons: ReturnType<typeof lesson>[], whole = true) => texts(checkCourse(lessons, whole), 'error')
  const second = { ordem: 2, chave: 'outra', titulo: 'Outra' }

  it('two courses, or two lessons with the same order, key or title', () => {
    expect(errors([lesson(), lesson({ ...second, curso: 'Outro' }, 'b.json')])).toEqual(['são 2 cursos: Curso de exemplo; Outro'])
    expect(errors([lesson(), lesson({ ...second, ordem: 1 }, 'b.json')])).toEqual(['ordem 1 repetida em a.json, b.json'])
    expect(errors([lesson(), lesson({ ...second, chave: 'exemplo-mate-do-corredor' }, 'b.json')])).toEqual(['chave exemplo-mate-do-corredor repetida em a.json, b.json'])
    expect(errors([lesson(), lesson({ ...second, titulo: 'O Mate  do corredor' }, 'b.json')])).toEqual(['lição o mate do corredor repetida em a.json, b.json'])
  })

  it('a hole in the order, unless the files are only some of the lessons', () => {
    expect(errors([lesson(), lesson({ ...second, ordem: 4 })])).toEqual(['ordem pulada: falta 2, 3'])
    expect(errors([lesson({ ordem: 4 })], false)).toEqual([])
  })

  it('a promise or a last sentence too long', () => {
    expect(errors([lesson({ promessa: 'a'.repeat(90), fica: 'uma '.repeat(25) })])).toEqual([])
    expect(errors([lesson({ promessa: 'a'.repeat(91), fica: 'uma '.repeat(26) })])).toEqual(['a.json: a promessa tem 91 letras (o limite é 90)', 'a.json: "fica" tem 26 palavras (o limite é 25)'])
  })

  it('only warns about a lesson too short or too long', () => {
    const challenge = (files[0].raw.desafios as object[])[2]
    for (const [size, looks] of [[2, 1], [3, 0], [12, 0], [13, 1]]) {
      const findings = checkCourse([lesson({ desafios: Array(size).fill(challenge) })], true)
      expect([texts(findings, 'error').length, texts(findings, 'look').length]).toEqual([0, looks])
    }
  })

  it('a field with a slip in its name', () => {
    expect(() => lesson({ promesa: 'x' })).toThrow('promesa')
    expect(() => lesson({ titulo: 'Mate | Desafio 1' })).toThrow('titulo')
  })
})

describe('what a challenge cannot take to the PGN', () => {
  const errors = (challenge: object) => texts(checkForPgn(readChallenges([{ fen: '7k/8/5KQ1/8/8/8/8/8 b - - 0 1', tipo: 'verdict', pede: 'É mate?', ...challenge }])[0]), 'error')

  it('a stalemate without the choices, or choices that say two things', () => {
    expect(errors({})).toHaveLength(1)
    expect(errors({ opcoes: ['É mate', 'Afogamento'] })).toEqual([])
    expect(errors({ opcoes: ['É mate', 'Não é mate'] })).toHaveLength(1)
    expect(errors({ opcoes: ['Afogamento', 'Empate'] })).toHaveLength(1)
  })

  it('braces, and marks that are not a colour and a square', () => {
    expect(errors({ opcoes: ['mate', 'stalemate'], pede: 'É {mate}?' })).toHaveLength(1)
    expect(() => errors({ casas: ['g8'] })).toThrow('casas')
    expect(() => errors({ setas: ['Ga1'] })).toThrow('setas')
  })
})
