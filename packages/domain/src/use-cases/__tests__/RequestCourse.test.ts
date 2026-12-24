import { describe, it, expect } from 'vitest'
import { InvalidCourseRequestError, RequestCourse } from '../RequestCourse'
import { openingFamilyKey, type CourseRequest } from '../../entities/CourseRequest'
import type { ICourseRequestRepository } from '../../repositories/ICourseRequestRepository'
import type { IVisitorHasher } from '../../services/IVisitorHasher'

function fakeRepo() {
  const stored: CourseRequest[] = []
  const repo: ICourseRequestRepository = {
    recordOnce: async (request) => {
      const same = stored.some(
        (s) => s.requester === request.requester && s.familyKey === request.familyKey && s.color === request.color && s.day === request.day,
      )
      if (same) return false
      stored.push(request)
      return true
    },
  }
  return { repo, stored }
}

const visitors: IVisitorHasher = {
  hash: async (day, ip, userAgent) => ({ visitor: `${day}/${ip}/${userAgent}`, address: `${day}/${ip}` }),
}

const at = (iso: string) => () => new Date(iso)
const base = { family: 'English Opening', color: 'white' as const, platform: 'chesscom' as const, language: 'pt' as const }

describe('RequestCourse', () => {
  it('records an anonymous request by the visitor, under a code of the day in Brasília', async () => {
    const { repo, stored } = fakeRepo()

    const result = await new RequestCourse(repo, visitors, at('2026-12-14T01:30:00Z')).execute({ ...base, userId: null, address: 'abc' })

    expect(result).toEqual({ created: true })
    expect(stored).toEqual([
      {
        family: 'English Opening',
        familyKey: 'english opening',
        color: 'white',
        platform: 'chesscom',
        language: 'pt',
        userId: null,
        requester: 'visitor:2026-12-13/course-request|abc',
        day: '2026-12-13',
      },
    ])
  })

  it('keeps the account of a signed-in player, so we can tell them when the course is out', async () => {
    const { repo, stored } = fakeRepo()

    await new RequestCourse(repo, visitors, at('2026-12-13T10:00:00Z')).execute({ ...base, userId: 'u1', address: 'abc' })

    expect(stored[0]).toMatchObject({ userId: 'u1', requester: 'user:u1' })
  })

  it('counts one request per person, opening and color a day', async () => {
    const { repo, stored } = fakeRepo()
    const morning = new RequestCourse(repo, visitors, at('2026-12-13T08:00:00Z'))
    const tomorrow = new RequestCourse(repo, visitors, at('2026-12-14T08:00:00Z'))

    expect(await morning.execute({ ...base, userId: null, address: 'abc' })).toEqual({ created: true })
    // The same opening, however it is spelled: the same request.
    expect(await morning.execute({ ...base, family: 'english-opening', userId: null, address: 'abc' })).toEqual({ created: false })
    expect(await morning.execute({ ...base, color: 'black', userId: null, address: 'abc' })).toEqual({ created: true })
    expect(await morning.execute({ ...base, userId: null, address: 'other' })).toEqual({ created: true })
    expect(await tomorrow.execute({ ...base, userId: null, address: 'abc' })).toEqual({ created: true })
    expect(stored).toHaveLength(4)
  })

  it('does not count an anonymous request whose day is already over', async () => {
    const { repo, stored } = fakeRepo()
    const gone: IVisitorHasher = { hash: async () => null }

    expect(await new RequestCourse(repo, gone).execute({ ...base, userId: null, address: 'abc' })).toEqual({ created: false })
    expect(await new RequestCourse(repo, gone).execute({ ...base, userId: 'u1', address: 'abc' })).toEqual({ created: true })
    expect(stored).toHaveLength(1)
  })

  it('stores the family without the variation the platform appends after a comma', async () => {
    const { repo, stored } = fakeRepo()

    await new RequestCourse(repo, visitors, at('2026-12-13T08:00:00Z')).execute({ ...base, family: ' Sicilian Defense, Najdorf ', userId: null, address: 'a' })

    expect(stored[0]).toMatchObject({ family: 'Sicilian Defense', familyKey: 'sicilian defense' })
  })

  it('refuses an empty family', async () => {
    const { repo } = fakeRepo()

    await expect(new RequestCourse(repo, visitors).execute({ ...base, family: '  ', userId: null, address: 'a' })).rejects.toBeInstanceOf(
      InvalidCourseRequestError,
    )
  })
})

describe('openingFamilyKey', () => {
  it("joins the platforms' spellings of the same family", () => {
    expect(openingFamilyKey("Queen's Gambit Declined")).toBe('queens gambit declined')
    expect(openingFamilyKey('Queens Gambit Declined')).toBe('queens gambit declined')
    expect(openingFamilyKey('Caro-Kann Defense')).toBe('caro kann defense')
  })
})
