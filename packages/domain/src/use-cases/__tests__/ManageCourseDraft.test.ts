import { describe, it, expect } from 'vitest'
import { OpenCoursePreview, PreviewLinkInvalidError, RenewPreviewLink, SetCourseStatus } from '../ManageCourseDraft'
import { CourseNotFoundError } from '../ManageCourseAccess'
import type { CourseDraftState, ICourseDraftRepository } from '../../repositories/ICourseDraftRepository'
import type { ICourseAccessRepository } from '../../repositories/ICourseAccessRepository'
import type { AccessSource } from '../../entities/CourseAccess'

const COURSE = 'defesa-siciliana'

function fakes(initial: CourseDraftState) {
  let stored = initial
  const access = new Map<string, AccessSource>()
  const drafts: ICourseDraftRepository = {
    find: async (course) => (course === stored.course ? stored : null),
    findByPreviewKey: async (key) => (key === stored.previewKey ? stored : null),
    findOpenLesson: async () => null,
    save: async (state) => {
      stored = state
      for (const [user, source] of access) if (source === 'PREVIEW') access.delete(user)
    },
  }
  const accessRepo: ICourseAccessRepository = {
    hasAccess: async (userId) => access.has(userId) && access.get(userId) !== 'PREVIEW',
    courseExists: async () => true,
    grant: async (userId, _course, source) => {
      if (!access.has(userId)) access.set(userId, source)
    },
    revoke: async () => {},
  }
  let made = 0
  const secrets = { generate: () => `segredo-${++made}` }
  return {
    access,
    state: () => stored,
    setStatus: new SetCourseStatus(drafts, secrets),
    renew: new RenewPreviewLink(drafts, secrets),
    open: new OpenCoursePreview(drafts, accessRepo),
  }
}

const draft: CourseDraftState = { course: COURSE, status: 'DRAFT', previewKey: 'link' }

describe('OpenCoursePreview', () => {
  it('gives the draft to whoever has the link', async () => {
    const { open, access } = fakes(draft)
    expect(await open.execute({ userId: 'visitante', previewKey: 'link' })).toEqual({ course: COURSE })
    expect(access.get('visitante')).toBe('PREVIEW')
  })

  it('refuses a wrong secret', async () => {
    const { open } = fakes(draft)
    await expect(open.execute({ userId: 'u', previewKey: 'outro' })).rejects.toBeInstanceOf(PreviewLinkInvalidError)
  })

  it('gives nothing once the course is published: the link only leads to its page', async () => {
    const { open, access } = fakes({ ...draft, status: 'PUBLISHED' })
    expect(await open.execute({ userId: 'u', previewKey: 'link' })).toEqual({ course: COURSE })
    expect(access.size).toBe(0)
  })
})

describe('SetCourseStatus', () => {
  it('publishing ends what the link had opened and keeps what was bought', async () => {
    const { open, setStatus, access } = fakes(draft)
    access.set('comprador', 'CODE')
    await open.execute({ userId: 'visitante', previewKey: 'link' })
    await setStatus.execute({ course: COURSE, status: 'PUBLISHED' })
    expect([...access.keys()]).toEqual(['comprador'])
  })

  it('back to draft, the course gets a new link', async () => {
    const { setStatus, state } = fakes({ ...draft, status: 'PUBLISHED' })
    await setStatus.execute({ course: COURSE, status: 'DRAFT' })
    expect(state()).toEqual({ course: COURSE, status: 'DRAFT', previewKey: 'segredo-1' })
  })

  it('asking for the state it already has changes nothing, so a double click keeps the link', async () => {
    const { setStatus, state } = fakes(draft)
    await setStatus.execute({ course: COURSE, status: 'DRAFT' })
    expect(state().previewKey).toBe('link')
  })

  it('refuses a course that does not exist', async () => {
    const { setStatus } = fakes(draft)
    await expect(setStatus.execute({ course: 'nada', status: 'PUBLISHED' })).rejects.toBeInstanceOf(CourseNotFoundError)
  })
})

describe('RenewPreviewLink', () => {
  it('ends the old link, for who already used it too', async () => {
    const { open, renew, access } = fakes(draft)
    await open.execute({ userId: 'visitante', previewKey: 'link' })
    await renew.execute(COURSE)
    expect(access.size).toBe(0)
    await expect(open.execute({ userId: 'visitante', previewKey: 'link' })).rejects.toBeInstanceOf(PreviewLinkInvalidError)
  })
})
