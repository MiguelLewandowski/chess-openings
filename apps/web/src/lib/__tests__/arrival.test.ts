import { describe, expect, it } from 'vitest'
import type { OpeningSummary } from '@chess-openings/domain'
import { arrivalOf, findArrivalCourse } from '../arrival'
import { bookLines, bookPreview } from '../arrival-text'
import type { ArrivalBook } from '../load-arrival'
import { messagesFor } from '@/i18n/messages'

const lesson = (id: string, order: number) => ({ id, title: `Título secreto ${id}`, order, branch: null })
const base = { audience: null, outcomes: [], replies: {}, styleTags: [], chosenStyle: null, access: { status: 'PUBLISHED' as const, mode: 'PAID' as const, freeLessonCount: 1, granted: false } }

const london: OpeningSummary = {
  ...base, id: 'o1', name: 'Sistema Londres', slug: 'sistema-londres', description: null, isTutorial: false,
  language: 'pt', family: null, style: null, paths: [], lessons: [lesson('l1', 1), lesson('l2', 2)],
}
const bishop: OpeningSummary = {
  ...base, id: 'o2', name: 'Abertura do Bispo', slug: 'abertura-do-bispo', description: null, isTutorial: false,
  language: 'pt', family: 'abertura-do-bispo', style: 'BALANCED', lessons: [lesson('b1', 1)],
  paths: [
    { id: 'o2', name: 'Abertura do Bispo — Equilibrado', slug: 'abertura-do-bispo-equilibrado', style: 'BALANCED', lessons: [lesson('b1', 1)] },
    { id: 'o3', name: 'Abertura do Bispo — Tático', slug: 'abertura-do-bispo-tatico', style: 'TACTICAL', lessons: [lesson('t1', 1)] },
  ],
}
const catalog = [london, bishop]

describe('arrivalOf', () => {
  it('reads a course, a lesson and a code from the path that asked for the sign-in', () => {
    expect(arrivalOf('/openings/sistema-londres')).toEqual({ kind: 'course', slug: 'sistema-londres' })
    expect(arrivalOf('/lessons/cmy0w3t3z0000')).toEqual({ kind: 'lesson', id: 'cmy0w3t3z0000' })
    expect(arrivalOf('/resgatar/abcd-efgh-jkmn')).toEqual({ kind: 'code', code: 'ABCD-EFGH-JKMN' })
  })

  it('knows a link whose code cannot be one', () => {
    expect(arrivalOf('/resgatar/123')).toEqual({ kind: 'code', code: null })
  })

  it('is null for any other page', () => {
    for (const path of ['', '/openings', '/painel', '/resgatar', '/openings/a/b', '//evil.example/openings/x']) expect(arrivalOf(path)).toBeNull()
  })
})

describe('findArrivalCourse', () => {
  it('finds a course, a family and one path of a family by slug', () => {
    expect(findArrivalCourse(catalog, { slug: 'sistema-londres' })).toMatchObject({ id: 'o1', lessonCount: 2 })
    expect(findArrivalCourse(catalog, { slug: 'abertura-do-bispo' })).toMatchObject({ id: 'o2', name: 'Abertura do Bispo' })
    expect(findArrivalCourse(catalog, { slug: 'abertura-do-bispo-tatico' })).toMatchObject({ id: 'o3' })
  })

  it('finds the course of a lesson, also in a path that is not the active one', () => {
    expect(findArrivalCourse(catalog, { lessonId: 'l2' })).toMatchObject({ id: 'o1' })
    expect(findArrivalCourse(catalog, { lessonId: 't1' })).toMatchObject({ id: 'o3' })
  })

  it('is null for what does not exist', () => {
    expect(findArrivalCourse(catalog, { slug: 'nada' })).toBeNull()
    expect(findArrivalCourse(catalog, { lessonId: 'nada' })).toBeNull()
  })
})

describe('the course in the sign-in page and in the link preview', () => {
  const book: ArrivalBook = { ...findArrivalCourse(catalog, { slug: 'sistema-londres' })!, cover: { fen: 'x', moves: '1.d4', player: 'white' }, startFen: null }

  it('says how many lessons and which side, in the language of the page', () => {
    expect(bookLines(book, 'pt', messagesFor('pt').home.shelf).details).toBe('2 lições, de brancas')
    expect(bookLines(book, 'en', messagesFor('en').home.shelf).details).toBe('2 lessons, with White')
    expect(bookLines(book, 'es', messagesFor('es').home.shelf).details).toBe('2 lecciones, con blancas')
  })

  it('previews the course by name, description and cover, without any lesson', () => {
    const preview = bookPreview({ book, canonical: '/openings/sistema-londres', locale: 'pt', t: messagesFor('pt') })
    expect(preview.title).toEqual({ absolute: 'Sistema Londres · Casa Philidor' })
    expect(preview.description).toMatch(/^2 lições, de brancas\. /)
    expect(preview.openGraph?.images).toEqual([expect.objectContaining({ url: '/openings/sistema-londres/capa', width: 1200, height: 630 })])
    expect(preview.twitter?.images).toEqual(['/openings/sistema-londres/capa'])
    expect(JSON.stringify(preview)).not.toMatch(/Título secreto/)

    const written = bookPreview({ book: { ...book, description: 'Uma promessa.' }, canonical: '/openings/sistema-londres', locale: 'pt', t: messagesFor('pt') })
    expect(written.description).toBe('Uma promessa.')
  })

  it('keeps the language in the addresses, for a robot that carries no cookie', () => {
    const preview = bookPreview({ book, canonical: '/en/login?next=%2Fopenings%2Fsistema-londres', locale: 'en', t: messagesFor('en') })
    expect(preview.openGraph?.images).toEqual([expect.objectContaining({ url: '/en/openings/sistema-londres/capa' })])
    expect(preview.alternates?.canonical).toBe('/en/login?next=%2Fopenings%2Fsistema-londres')
  })

  it("uses the course's own description when it has one", () => {
    const described = { ...book, description: 'Um plano simples contra tudo.' }
    expect(bookPreview({ book: described, canonical: '/x', locale: 'pt', t: messagesFor('pt') }).description).toBe('Um plano simples contra tudo.')
  })
})
