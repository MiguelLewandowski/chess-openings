import { describe, it, expect } from 'vitest'
import { GrantCourseAccess, RevokeCourseAccess, CourseNotFoundError } from '../ManageCourseAccess'
import type { ICourseAccessRepository } from '../../repositories/ICourseAccessRepository'

function fake(courses: string[]) {
  const access = new Map<string, string>()
  const repo: ICourseAccessRepository = {
    hasAccess: async (userId, course) => access.has(`${userId}:${course}`),
    courseExists: async (course) => courses.includes(course),
    grant: async (userId, course, source) => {
      access.set(`${userId}:${course}`, source)
    },
    revoke: async (userId, course) => {
      access.delete(`${userId}:${course}`)
    },
  }
  return { repo, access }
}

describe('GrantCourseAccess / RevokeCourseAccess', () => {
  it('grants a course by hand, marked as given by an admin', async () => {
    const { repo, access } = fake(['defesa-siciliana'])
    await new GrantCourseAccess(repo).execute({ userId: 'u1', course: 'defesa-siciliana' })
    expect(access.get('u1:defesa-siciliana')).toBe('ADMIN')
  })

  it('refuses to grant a course that does not exist', async () => {
    const { repo } = fake([])
    await expect(new GrantCourseAccess(repo).execute({ userId: 'u1', course: 'x' })).rejects.toBeInstanceOf(CourseNotFoundError)
  })

  it('revokes the access', async () => {
    const { repo, access } = fake(['defesa-siciliana'])
    await new GrantCourseAccess(repo).execute({ userId: 'u1', course: 'defesa-siciliana' })
    await new RevokeCourseAccess(repo).execute({ userId: 'u1', course: 'defesa-siciliana' })
    expect(access.has('u1:defesa-siciliana')).toBe(false)
  })
})
