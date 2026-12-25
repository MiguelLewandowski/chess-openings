import { describe, it, expect } from 'vitest'
import type { CourseAccessView, LessonSummary } from '@chess-openings/domain'
import { accountHref, afterFreeLesson, codeProblem, lockedCourseFrom, offerAtEnd, paywalledLessonIds, redeemErrorCode, unlockSample } from '../course-access'
import { messagesFor } from '@/i18n/messages'

const lessons: LessonSummary[] = [1, 2, 3, 4].map((order) => ({ id: `l${order}`, title: `Lição ${order}`, order, branch: null }))
const course = (access: CourseAccessView) => ({ access, lessons })

describe('paywalledLessonIds', () => {
  it('locks nothing in a free course', () => {
    expect(paywalledLessonIds(course({ status: 'PUBLISHED', mode: 'FREE', freeLessonCount: 2, granted: false })).size).toBe(0)
  })

  it('locks the lessons past the free sample of a paid course', () => {
    expect([...paywalledLessonIds(course({ status: 'PUBLISHED', mode: 'PAID', freeLessonCount: 2, granted: false }))]).toEqual(['l3', 'l4'])
  })

  it('locks nothing once the student has the course', () => {
    expect(paywalledLessonIds(course({ status: 'PUBLISHED', mode: 'PAID', freeLessonCount: 2, granted: true })).size).toBe(0)
  })
})

describe('afterFreeLesson', () => {
  const paid = (granted: boolean, freeLessonCount = 1) => course({ status: 'PUBLISHED', mode: 'PAID', freeLessonCount, granted })
  const [l1, l2, , l4] = lessons

  it('offers the whole course when the next lesson is closed', () => {
    expect(afterFreeLesson(paid(false), l1, l2)).toEqual({ next: l2, offer: 'whole' })
  })

  it('offers it in one line while the next lesson is free', () => {
    expect(afterFreeLesson(paid(false, 2), l1, l2)).toEqual({ next: l2, offer: 'line' })
  })

  it('goes to a free lesson still ahead before offering it whole', () => {
    // The next lesson of the branch is the 4th, closed; the 2nd is free, in another branch.
    expect(afterFreeLesson(paid(false, 2), l1, l4)).toEqual({ next: l2, offer: 'line' })
  })

  it('goes on to the next lesson with an API that does not send the access yet', () => {
    expect(afterFreeLesson({ lessons }, l1, l2)).toEqual({ next: l2, offer: null })
  })

  it('leaves the way on as it is for who has the course, and at its last lesson', () => {
    expect(afterFreeLesson(paid(true), l1, l2)).toEqual({ next: l2, offer: null })
    expect(afterFreeLesson(paid(true), l4, undefined)).toEqual({ next: undefined, offer: null })
  })
})

describe('offerAtEnd', () => {
  it.each(['whole', 'line'] as const)('sells (%s) at the end of the lesson, never in a review nor on the trail', (rest) => {
    expect(offerAtEnd(rest, { requested: false, fromTrail: false })).toBe(rest)
    expect(offerAtEnd(rest, { requested: true, fromTrail: false })).toBeNull()
    expect(offerAtEnd(rest, { requested: false, fromTrail: true })).toBeNull()
  })
})

describe('lockedCourseFrom', () => {
  it('reads the course from the API refusal', () => {
    const body = { statusCode: 403, code: 'COURSE_LOCKED', course: { slug: 'defesa-siciliana', name: 'Defesa Siciliana' } }
    expect(lockedCourseFrom(body)).toEqual({ slug: 'defesa-siciliana', name: 'Defesa Siciliana', language: null, offer: null, price: null })
  })

  it('reads the course language, so the locked screen speaks it', () => {
    const body = { code: 'COURSE_LOCKED', course: { slug: 'caro-kann', name: 'Caro-Kann', language: 'en' } }
    expect(lockedCourseFrom(body)).toEqual({ slug: 'caro-kann', name: 'Caro-Kann', language: 'en', offer: null, price: null })
    expect(lockedCourseFrom({ ...body, course: { ...body.course, language: 'klingon' } })?.language).toBeNull()
  })

  it('reads where the course is sold', () => {
    const offer = { buyUrl: 'https://loja.exemplo.com/curso', priceText: 'R$ 10' }
    expect(lockedCourseFrom({ code: 'COURSE_LOCKED', course: { slug: 'caro-kann', name: 'Caro-Kann', offer } })?.offer).toEqual(offer)
  })

  it('ignores any other 403 (e.g. an admin route)', () => {
    expect(lockedCourseFrom({ statusCode: 403, message: 'Insufficient role.' })).toBeNull()
    expect(lockedCourseFrom(null)).toBeNull()
  })
})

describe('redeemErrorCode', () => {
  it('names each refusal by the code the API sent', () => {
    expect(redeemErrorCode(404, { code: 'ACCESS_CODE_INVALID' })).toBe('ACCESS_CODE_INVALID')
    expect(redeemErrorCode(410, { code: 'ACCESS_CODE_EXPIRED' })).toBe('ACCESS_CODE_EXPIRED')
    expect(redeemErrorCode(410, { code: 'ACCESS_CODE_REFUNDED' })).toBe('ACCESS_CODE_REFUNDED')
    expect(redeemErrorCode(409, { code: 'ACCESS_CODE_EXHAUSTED' })).toBe('ACCESS_CODE_EXHAUSTED')
    expect(redeemErrorCode(403, { code: 'GUEST_CANNOT_REDEEM' })).toBe('GUEST_CANNOT_REDEEM')
  })

  it('asks to wait after too many attempts', () => {
    expect(redeemErrorCode(429, null)).toBe('TOO_MANY')
  })

  it('treats text the API refused as a code it did not find', () => {
    expect(redeemErrorCode(400, { message: ['code must be shorter'] })).toBe('ACCESS_CODE_INVALID')
  })

  it('falls back to a generic refusal for anything else', () => {
    expect(redeemErrorCode(500, { code: 'SOMETHING_NEW' })).toBe('UNKNOWN')
  })
})

describe('codeProblem', () => {
  it('says why the code opens nothing, and nothing about a good one', () => {
    expect(codeProblem('ready')).toBeNull()
    expect(codeProblem('used')).toBe('ACCESS_CODE_EXHAUSTED')
    expect(codeProblem('expired')).toBe('ACCESS_CODE_EXPIRED')
    expect(codeProblem('refunded')).toBe('ACCESS_CODE_REFUNDED')
  })
})

describe('accountHref', () => {
  it('comes back to the code after the account', () => {
    expect(accountHref('register', 'QAAA-BBBB-CCCC')).toBe('/register?next=%2Fresgatar%2FQAAA-BBBB-CCCC')
  })

  it('leaves out what a safe path would refuse', () => {
    expect(accountHref('login', '//evil.com?x')).toBe('/login?next=%2Fresgatar%2Fevilcomx')
  })
})

describe('unlockSample', () => {
  const pt = messagesFor('pt').access.unlock
  const en = messagesFor('en').access.unlock

  it('says how many lessons are free and how many open with the full course', () => {
    expect(unlockSample(pt, 2, 15)).toBe('As 2 primeiras lições são grátis. As outras 13 abrem com o curso completo.')
    expect(unlockSample(pt, 1, 15)).toBe('A primeira lição é grátis. As outras 14 abrem com o curso completo.')
    expect(unlockSample(pt, 0, 15)).toBe('As lições deste curso abrem com o curso completo.')
    expect(unlockSample(en, 2, 15)).toBe('The first 2 lessons are free. The other 13 open with the full course.')
  })
})
