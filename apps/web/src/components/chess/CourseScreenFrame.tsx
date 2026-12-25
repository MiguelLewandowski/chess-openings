import type { ReactNode } from 'react'
import { Languages } from 'lucide-react'
import { ClientMessages } from '@/i18n/ClientMessages'
import type { CourseScreen } from '@/lib/course-language'
import { CourseLanguageProvider } from './CourseLanguage'

// Everything inside speaks the course language: the Client Components below read it from
// here instead of the layouts, so buttons, counters, the coach and the notation
// toggle follow the course. The menu around it (AppShell) stays in the interface language.
// `strip`: a draft's own line, in the place of the notice of the language.
export function CourseScreenFrame({ screen, strip, children }: { screen: CourseScreen; strip?: ReactNode; children: ReactNode }) {
  // In the interface's own language the layouts already sent these texts.
  const sameLanguage = screen.locale === screen.interfaceLocale
  return (
    <ClientMessages locale={screen.locale} areas={sameLanguage ? [] : ['access', 'board', 'challenge', 'chess', 'common', 'habit', 'legal', 'lesson', 'pawn', 'play', 'trail']}>
      <CourseLanguageProvider language={screen.locale}>
        <div lang={screen.locale} className="flex-1 flex flex-col">
          {strip}
          {!strip && screen.notice && (
            <p
              lang={screen.interfaceLocale}
              role="note"
              className="flex items-center gap-2 h-9 shrink-0 px-4 sm:px-6 border-b border-border-subtle bg-surface-sunken text-[16px] leading-none text-ink-600"
            >
              <Languages aria-hidden className="h-3.5 w-3.5 shrink-0" />
              {screen.notice}
            </p>
          )}
          {children}
        </div>
      </CourseLanguageProvider>
    </ClientMessages>
  )
}
