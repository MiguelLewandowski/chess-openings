import type { IngestStudyData } from '../entities/StudyContent'

// Which stored opening a study replaces: a path of a family by family and style, any other
// by its slug.
export type StudyIdentity = Pick<IngestStudyData, 'openingSlug' | 'family' | 'style'>

export interface IContentRepository {
  // Students' review records that replacing the opening's lessons would erase.
  countProgress(study: StudyIdentity): Promise<number>
  upsertStudy(data: IngestStudyData): Promise<{ id: string; name: string }>
}
