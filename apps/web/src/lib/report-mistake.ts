import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { contactMail } from './contact'

export interface MistakePlace {
  course: string
  lesson: string
  // "4.Cf3", as the page shows it; null before the first move.
  move: string | null
  // The lesson's address, without the site.
  page: string
  // What was already written about it.
  wrong?: string
}

// The e-mail a student sends about a mistake: where it is comes filled in, what is wrong is theirs.
export function reportMistakeMail({ course, lesson, move, page, wrong }: MistakePlace, t: Messages['legal']['mistake']): string {
  return contactMail({
    subject: format(t.subject, { course }),
    body: [
      format(t.course, { course }),
      format(t.lesson, { lesson }),
      format(t.move, { move: move ?? t.start }),
      format(t.page, { page }),
      '',
      t.what,
      wrong ?? '',
    ].join('\r\n'),
  })
}
