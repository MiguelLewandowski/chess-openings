import type { Locale } from '@/i18n/locales'
import { format } from '@/i18n/format'
import { listText } from './course-cover'

// The importer stores this when a study has no description of its own; it is not copy for students.
const PLACEHOLDER = /^auto-imported$/i
const MAX_LISTED = 3

// The course's own description, when someone wrote one.
export function ownDescription(description: string | null): string | null {
  const text = description?.trim()
  return text && !PLACEHOLDER.test(text) ? text : null
}

export interface BlurbWords {
  linesAgainst: string
  more: string
}

// The line under an opening's name in the catalog: its own description, or else which replies
// its lessons cover ("Linhas contra 2.d4 e 2.Cf3."). Null when there is nothing to say.
export function openingBlurb(
  description: string | null,
  lessons: { branch: string | null }[],
  locale: Locale,
  words: BlurbWords,
): string | null {
  const text = ownDescription(description)
  if (text) return text

  const branches = [...new Set(lessons.map((lesson) => lesson.branch).filter((b): b is string => Boolean(b)))]
  if (branches.length === 0) return null

  const listed = branches.slice(0, MAX_LISTED)
  const rest = branches.length - listed.length
  const items = rest > 0 ? [...listed, format(words.more, { count: rest })] : listed
  return format(words.linesAgainst, { list: listText(locale, items) })
}
