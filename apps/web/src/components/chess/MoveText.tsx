'use client'

import type { Language } from '@chess-openings/domain'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { useCourseLanguage } from './CourseLanguage'

// Text that may contain moves (a coach comment, a lesson title), shown the way the student
// chose: spelled out or in notation. Usable from Server Components. `language` is the language
// the text is written in; by default the course's on screen, or the interface's outside one.
export function MoveText({ text, language }: { text: string; language?: Language }) {
  const style = useNotationStyle()
  const courseLanguage = useCourseLanguage()
  return <>{formatMoves(text, style, language ?? courseLanguage)}</>
}
