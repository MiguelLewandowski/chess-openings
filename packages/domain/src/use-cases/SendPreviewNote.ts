import { CONTACT_EMAIL, previewNoteEmail } from '../entities/PreviewNote'
import type { ICourseDraftRepository } from '../repositories/ICourseDraftRepository'
import type { IMailer } from '../services/IMailer'

export class DraftLessonNotFoundError extends Error {
  constructor(lessonId: string) {
    super(`Lesson '${lessonId}' is not in a draft open to this reader.`)
  }
}

export interface SendPreviewNoteInput {
  userId: string
  lessonId: string
  move: string | null
  // The position on the board: where the lesson's own phrase is looked up.
  fen: string | null
  text: string
  // The web's address; the link in the e-mail points there.
  webUrl: string
}

// "I would not put it that way": only from inside a draft the reader opened, so nobody writes to
// the house's mailbox by the lesson of a published course.
export class SendPreviewNote {
  constructor(
    private readonly drafts: Pick<ICourseDraftRepository, 'findOpenLesson'>,
    private readonly mailer: IMailer,
  ) {}

  async execute({ userId, lessonId, move, fen, text, webUrl }: SendPreviewNoteInput): Promise<void> {
    const found = await this.drafts.findOpenLesson(userId, lessonId, fen)
    if (!found) throw new DraftLessonNotFoundError(lessonId)
    const link = `${webUrl.replace(/\/+$/, '')}/lessons/${lessonId}`
    await this.mailer.send({ to: CONTACT_EMAIL, ...previewNoteEmail({ ...found, move, text, link }) })
  }
}
