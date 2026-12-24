import type { CourseStatus } from '../entities/CourseAccess'
import type { ICourseAccessRepository } from '../repositories/ICourseAccessRepository'
import type { CourseDraftState, ICourseDraftRepository } from '../repositories/ICourseDraftRepository'
import type { ISecretTokens } from '../services/ISecretTokens'
import { CourseNotFoundError } from './ManageCourseAccess'

// Puts a course on sale, or takes it back to draft. Publishing ends what the secret link had opened:
// from then on the course is paid for. Whoever bought it keeps it in both directions.
export class SetCourseStatus {
  constructor(
    private readonly drafts: ICourseDraftRepository,
    private readonly secrets: Pick<ISecretTokens, 'generate'>,
  ) {}

  async execute({ course, status }: { course: string; status: CourseStatus }): Promise<CourseDraftState> {
    const current = await this.drafts.find(course)
    if (!current) throw new CourseNotFoundError(course)
    if (current.status === status) return current

    // A course back to draft gets a new link: the old one may have been passed around at launch.
    const next = { course, status, previewKey: status === 'DRAFT' ? this.secrets.generate() : current.previewKey }
    await this.drafts.save(next)
    return next
  }
}

// A new secret: the old link stops working, for those who already used it too.
export class RenewPreviewLink {
  constructor(
    private readonly drafts: ICourseDraftRepository,
    private readonly secrets: Pick<ISecretTokens, 'generate'>,
  ) {}

  async execute(course: string): Promise<CourseDraftState> {
    const current = await this.drafts.find(course)
    if (!current) throw new CourseNotFoundError(course)
    const next = { ...current, previewKey: this.secrets.generate() }
    await this.drafts.save(next)
    return next
  }
}

export class PreviewLinkInvalidError extends Error {
  constructor() {
    super('Este link de prévia não vale mais.')
  }
}

// Whoever has the link plays the whole draft, a guest too: nothing was bought that a lost cookie
// could take away. Once the course is published the link only leads to its page.
export class OpenCoursePreview {
  constructor(
    private readonly drafts: ICourseDraftRepository,
    private readonly access: ICourseAccessRepository,
  ) {}

  async execute({ userId, previewKey }: { userId: string; previewKey: string }): Promise<{ course: string }> {
    const draft = await this.drafts.findByPreviewKey(previewKey)
    if (!draft) throw new PreviewLinkInvalidError()
    if (draft.status === 'DRAFT') await this.access.grant(userId, draft.course, 'PREVIEW')
    return { course: draft.course }
  }
}
