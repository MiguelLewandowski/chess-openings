import { describe, it, expect } from 'vitest'
import type { CourseAccessView, LessonSummary } from '@chess-openings/domain'
import { lockedCourseFrom, paywalledLessonIds, redeemErrorText } from '../course-access'

const lessons: LessonSummary[] = [1, 2, 3, 4].map((order) => ({ id: `l${order}`, title: `Lição ${order}`, order, branch: null }))
const course = (access: CourseAccessView) => ({ access, lessons })

describe('paywalledLessonIds', () => {
  it('locks nothing in a free course', () => {
    expect(paywalledLessonIds(course({ mode: 'FREE', freeLessonCount: 2, granted: false })).size).toBe(0)
  })

  it('locks the lessons past the free sample of a paid course', () => {
    expect([...paywalledLessonIds(course({ mode: 'PAID', freeLessonCount: 2, granted: false }))]).toEqual(['l3', 'l4'])
  })

  it('locks nothing once the student has the course', () => {
    expect(paywalledLessonIds(course({ mode: 'PAID', freeLessonCount: 2, granted: true })).size).toBe(0)
  })
})

describe('lockedCourseFrom', () => {
  it('reads the course from the API refusal', () => {
    const body = { statusCode: 403, code: 'COURSE_LOCKED', course: { slug: 'defesa-siciliana', name: 'Defesa Siciliana' } }
    expect(lockedCourseFrom(body)).toEqual({ slug: 'defesa-siciliana', name: 'Defesa Siciliana' })
  })

  it('ignores any other 403 (e.g. an admin route)', () => {
    expect(lockedCourseFrom({ statusCode: 403, message: 'Insufficient role.' })).toBeNull()
    expect(lockedCourseFrom(null)).toBeNull()
  })
})

describe('redeemErrorText', () => {
  it('explains each refusal in plain words', () => {
    expect(redeemErrorText(404, { code: 'ACCESS_CODE_INVALID' })).toMatch(/não encontrado/)
    expect(redeemErrorText(410, { code: 'ACCESS_CODE_EXPIRED' })).toMatch(/venceu/)
    expect(redeemErrorText(409, { code: 'ACCESS_CODE_EXHAUSTED' })).toMatch(/já foi usado/)
    expect(redeemErrorText(403, { code: 'GUEST_CANNOT_REDEEM' })).toMatch(/crie uma conta/i)
  })

  it('asks to wait after too many attempts', () => {
    expect(redeemErrorText(429, null)).toMatch(/Espere um minuto/)
  })

  it('treats text the API refused as a code it did not find', () => {
    expect(redeemErrorText(400, { message: ['code must be shorter'] })).toMatch(/não encontrado/)
  })
})
