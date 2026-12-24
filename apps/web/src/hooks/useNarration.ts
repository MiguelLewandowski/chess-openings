'use client'

import type { Language } from '@chess-openings/domain'
import { useCourseLanguage } from '@/components/chess/CourseLanguage'
import { useI18n } from '@/i18n/client'
import { narrationText, type CoachLine } from '@/lib/coach-message'
import { useNotationStyle } from '@/lib/notation-preference'

// What the coach says, in the interface language for its generic lines and in the course's for
// its comments, with the moves the way the student reads them.
export function useNarration(line: CoachLine): { text: string; language: Language } {
  const { t, locale } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  return narrationText(line, { messages: t.chess.narration, locale, courseLanguage, style })
}
