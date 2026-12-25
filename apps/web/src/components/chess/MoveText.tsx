'use client'

import type { Language } from '@chess-openings/domain'
import { useEffect, useSyncExternalStore } from 'react'
import { late } from '@/lib/late'
import { useNotationStyle } from '@/lib/notation-style'
import { useCourseLanguage } from './CourseLanguage'

// Notation is the default and needs nothing; how a move is said comes for who asked for words.
const WORDS = late(() => import('@/lib/notation-words').then((file) => file.toWords))

// Text that may contain moves (a coach comment, a lesson title), shown the way the student
// chose: spelled out or in notation. Usable from Server Components. `language` is the language
// the text is written in; by default the course's on screen, or the interface's outside one.
export function MoveText({ text, language }: { text: string; language?: Language }) {
  const style = useNotationStyle()
  const courseLanguage = useCourseLanguage()
  const toWords = useSyncExternalStore(WORDS.subscribe, WORDS.current, () => null)
  useEffect(() => {
    if (style === 'words') void WORDS.load()
  }, [style])
  return <>{style === 'words' && toWords ? toWords(text, language ?? courseLanguage) : text}</>
}
