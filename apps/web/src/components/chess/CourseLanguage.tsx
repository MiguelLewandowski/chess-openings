'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { Language } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'

const CourseLanguageContext = createContext<Language | null>(null)

// The language of the course on screen. Its comments, glossary and the letters of its moves
// follow it, whatever the interface language is.
export function CourseLanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <CourseLanguageContext.Provider value={language}>{children}</CourseLanguageContext.Provider>
}

// Outside a course (the landing demo, free play) the moves follow the interface.
export function useCourseLanguage(): Language {
  const course = useContext(CourseLanguageContext)
  const { locale } = useI18n()
  return course ?? locale
}
