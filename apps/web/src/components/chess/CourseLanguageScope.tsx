import type { ReactNode } from 'react'
import type { Language } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { CourseLanguageProvider } from './CourseLanguage'

// A piece of a screen about courses of one language (the "In other languages" shelf of the
// gallery): the Client Components inside read the course language instead of the interface's,
// so a card never mixes the two.
export function CourseLanguageScope({ language, className, children }: { language: Language; className?: string; children: ReactNode }) {
  return (
    <I18nProvider locale={language} messages={messagesFor(language)}>
      <CourseLanguageProvider language={language}>
        <div lang={language} className={className}>
          {children}
        </div>
      </CourseLanguageProvider>
    </I18nProvider>
  )
}
