import { CHALLENGE_MAX_WORDS, LESSON_PARTS, LESSON_PROMISE_MAX_LENGTH, writeLessonPart } from '@chess-openings/domain'
import { z } from 'zod'
import type { Finding } from './claims'
import { readChallenges, type ChallengeEntry } from './read'

// A course of challenges, one file per lesson: { curso, ordem, chave, titulo, promessa, fica, desafios }.

const MIN_CHALLENGES = 3
const MAX_CHALLENGES = 12

const line = z.string().trim().transform((text) => text.replace(/\s+/g, ' '))

// Strict: a field with a slip in its name would be lost in silence.
const lessonSchema = z.strictObject({
  curso: line.pipe(z.string().min(1)),
  ordem: z.number().int().min(1),
  // The one of the lesson this takes the place of, whose progress it keeps, or a new one.
  chave: z.string().regex(/^[\w-]+$/, 'use só letras sem acento, números e traço'),
  titulo: line.pipe(z.string().min(1).refine((title) => !title.includes(' | '), 'não pode ter " | "')),
  promessa: line.nullish(),
  fica: line.nullish(),
  // The lesson that teaches what the squares are called: before it, no sentence may name one.
  ensinaCasas: z.boolean().nullish(),
  // The part of an opening course it belongs to, as [Part] says it. A course of the rules has none.
  parte: z.enum(LESSON_PARTS.map(writeLessonPart)).nullish(),
  desafios: z.array(z.record(z.string(), z.unknown())),
})

export interface CourseLesson extends Omit<z.infer<typeof lessonSchema>, 'desafios'> {
  file: string
  challenges: ChallengeEntry[]
}

// A lesson of a course, and not the loose list of challenges the check also reads.
export const isLessonFile = (raw: unknown): boolean => typeof raw === 'object' && raw !== null && !Array.isArray(raw) && 'titulo' in raw

export function readLesson(raw: unknown, file: string): CourseLesson {
  const parsed = lessonSchema.safeParse(raw)
  if (!parsed.success) throw new Error(`${file}:\n${parsed.error.issues.map((issue) => `  ${issue.path.join('.') || 'lição'}: ${issue.message}`).join('\n')}`)
  const { desafios, ...lesson } = parsed.data
  return { ...lesson, file, challenges: readChallenges(desafios.map((challenge, i) => ({ ...challenge, licao: `"${lesson.titulo}"`, ordem: i + 1 }))) }
}

// What only the lessons together show. `whole`: they are the course, and not some of its lessons.
export function checkCourse(lessons: CourseLesson[], whole: boolean): Finding[] {
  const error = (text: string): Finding => ({ level: 'error', text })
  const look = (text: string): Finding => ({ level: 'look', text })
  const findings: Finding[] = []

  const courses = [...new Set(lessons.map((lesson) => lesson.curso))]
  if (courses.length > 1) findings.push(error(`são ${courses.length} cursos: ${courses.join('; ')}`))
  const repeated = (name: string, of: (lesson: CourseLesson) => string | number) => {
    for (const [value, files] of groupBy(lessons, of)) if (files.length > 1) findings.push(error(`${name} ${value} repetida em ${files.map((one) => one.file).join(', ')}`))
  }
  repeated('ordem', (lesson) => lesson.ordem)
  repeated('chave', (lesson) => lesson.chave)
  repeated('lição', (lesson) => lesson.titulo.toLowerCase())
  if (whole) {
    const orders = new Set(lessons.map((lesson) => lesson.ordem))
    const missing = Array.from({ length: Math.max(0, ...orders) }, (_, i) => i + 1).filter((order) => !orders.has(order))
    if (missing.length > 0) findings.push(error(`ordem pulada: falta ${missing.join(', ')}`))
  }

  for (const { file, promessa, fica, challenges } of lessons) {
    if (!promessa) findings.push(look(`${file}: sem promessa`))
    else if (promessa.length > LESSON_PROMISE_MAX_LENGTH) findings.push(error(`${file}: a promessa tem ${promessa.length} letras (o limite é ${LESSON_PROMISE_MAX_LENGTH})`))
    const words = fica ? fica.split(' ').length : 0
    if (words === 0) findings.push(look(`${file}: sem a frase que fica`))
    else if (words > CHALLENGE_MAX_WORDS) findings.push(error(`${file}: "fica" tem ${words} palavras (o limite é ${CHALLENGE_MAX_WORDS})`))
    if (challenges.length === 0) findings.push(error(`${file}: sem desafios`))
    else if (challenges.length < MIN_CHALLENGES || challenges.length > MAX_CHALLENGES) findings.push(look(`${file}: ${challenges.length} desafios (o esperado é de ${MIN_CHALLENGES} a ${MAX_CHALLENGES})`))
  }
  return findings
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item])
  return groups
}
