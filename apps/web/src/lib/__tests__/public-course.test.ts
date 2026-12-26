import { describe, expect, it } from 'vitest'
import type { OpeningSummary } from '@chess-openings/domain'
import { publicCourse } from '../public-course'
import { publicPagePath } from '../public-page-path'
import { siteAddresses } from '../site-map'

const lesson = (id: string, order: number, branch: string | null = null) => ({ id, title: `Lição ${id}`, order, branch })
const free = { status: 'PUBLISHED' as const, mode: 'FREE' as const, freeLessonCount: 2, granted: false }
const base = { audience: null, outcomes: [], replies: {}, styleTags: [], chosenStyle: null, description: null, isTutorial: false, family: null, style: null, paths: [], access: free }

const london: OpeningSummary = { ...base, id: 'o1', name: 'Sistema Londres', slug: 'sistema-londres', language: 'pt', lessons: [lesson('l1', 1, '1...d5'), lesson('l2', 2, '1...d5'), lesson('l3', 3, '1...Cf6')] }
const caro: OpeningSummary = {
  ...base, id: 'o2', name: 'Caro-Kann', slug: 'caro-kann', language: 'en', family: 'caro-kann', style: 'BALANCED', lessons: [lesson('c1', 1)],
  paths: [
    { id: 'o2', name: 'Caro-Kann — Balanced', slug: 'caro-kann-balanced', style: 'BALANCED', lessons: [lesson('c1', 1)] },
    { id: 'o3', name: 'Caro-Kann — Tactical', slug: 'caro-kann-tactical', style: 'TACTICAL', lessons: [lesson('t1', 1)] },
  ],
}

describe('publicPagePath', () => {
  it('opens a course to whoever has no session, at the same address', () => {
    expect(publicPagePath('/openings/sistema-londres', false)).toBe('/livro/sistema-londres')
    expect(publicPagePath('/openings/sistema-londres/', false)).toBe('/livro/sistema-londres')
  })

  it('opens the repertoire to them too', () => {
    expect(publicPagePath('/repertorio', false)).toBe('/repertorio/visita')
    expect(publicPagePath('/repertorio', true)).toBeNull()
    expect(publicPagePath('/repertorio/visita', false)).toBeNull()
  })

  it('leaves the student in the notebook, and every other address alone', () => {
    expect(publicPagePath('/openings/sistema-londres', true)).toBeNull()
    for (const path of ['/openings', '/openings/', '/openings/x/capa', '/lessons/abc', '/']) expect(publicPagePath(path, false)).toBeNull()
  })
})

describe('publicCourse', () => {
  it('lists every lesson by its branch and opens the first one', () => {
    const course = publicCourse([london], 'sistema-londres')
    expect(course?.index.map((group) => [group.branch, group.rows.length])).toEqual([['1...d5', 2], ['1...Cf6', 1]])
    expect(course).toMatchObject({ firstLesson: '/lessons/l1', first: { number: 1, label: 'Lição l1' } })
  })

  it("sends a path to its family's address, with the path's own lessons", () => {
    expect(publicCourse([caro], 'caro-kann-tactical')).toMatchObject({ slug: 'caro-kann', firstLesson: '/lessons/t1' })
  })

  it('has no first lesson when a visitor may not open it, and says which are closed', () => {
    const paid = { ...london, access: { ...free, mode: 'PAID' as const, freeLessonCount: 0 } }
    const course = publicCourse([paid], 'sistema-londres')
    expect(course?.firstLesson).toBeUndefined()
    expect(course?.index[0].rows[0].state).toBe('paywalled')
  })

  describe('a course that opens with what an opening is', () => {
    const start = (id: string, order: number) => ({ ...lesson(id, order), part: 'START' as const })
    const whole = { ...london, lessons: [start('welcome', 1), start('idea', 2), lesson('l1', 3, '1...d5')] }

    it('starts at the idea of the opening, and offers the welcome to who is starting out', () => {
      expect(publicCourse([whole], 'sistema-londres')).toMatchObject({ firstLesson: '/lessons/idea', first: { number: 2 }, welcome: { id: 'welcome', number: 1 } })
      expect(publicCourse([london], 'sistema-londres')?.welcome).toBeUndefined()
    })

    it('opens the welcome when it is all the free sample has', () => {
      const paid = { ...whole, access: { ...free, mode: 'PAID' as const, freeLessonCount: 1 } }
      const course = publicCourse([paid], 'sistema-londres')
      expect(course).toMatchObject({ firstLesson: '/lessons/welcome', first: { number: 1 } })
      expect(course?.welcome).toBeUndefined()
    })
  })

  it('counts what is free and what is sold', () => {
    const paid = { ...london, access: { ...free, mode: 'PAID' as const, freeLessonCount: 1 } }
    expect(publicCourse([paid], 'sistema-londres')).toMatchObject({ lessons: 3, closed: 2, firstLesson: '/lessons/l1' })
    expect(publicCourse([london], 'sistema-londres')).toMatchObject({ lessons: 3, closed: 0 })
  })

  it('does not know a course that is not on the shelf', () => {
    expect(publicCourse([london], 'rascunho')).toBeNull()
  })
})

describe('siteAddresses', () => {
  it('has each book once, in its own language', () => {
    const paths = siteAddresses([london, caro], true).map((address) => address.path)
    expect(paths).toContain('/openings/sistema-londres')
    expect(paths).toContain('/en/openings/caro-kann')
    expect(paths).not.toContain('/en/openings/sistema-londres')
  })

  it('leaves out a language without a book, and lets it in with the first one', () => {
    const es = (catalog: OpeningSummary[]) => siteAddresses(catalog, true).filter((address) => address.path.startsWith('/es'))
    expect(es([london, caro])).toEqual([])
    expect(Object.keys(siteAddresses([london, caro], true)[0].languages ?? {})).toHaveLength(2)
    expect(es([london, { ...caro, language: 'es' }])).not.toEqual([])
  })
  it('has the repertoire only once it is open', () => {
    const paths = (open: boolean) => siteAddresses([london], open).map((address) => address.path)
    expect(paths(true)).toContain('/repertorio')
    expect(paths(false)).not.toContain('/repertorio')
  })
})
