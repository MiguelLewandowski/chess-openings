import type { ReactNode } from 'react'
import type { Language } from '@chess-openings/domain'

/** The words of the button that opens a lesson: what it does and, smaller, the lesson's name. */
export function PlayLesson({ name, language, children }: { name: string; language: Language; children: ReactNode }) {
  return (
    <span className="block">
      {children}
      <span lang={language} className="mt-0.5 block text-caption font-normal tracking-normal text-pretty">
        {name}
      </span>
    </span>
  )
}
