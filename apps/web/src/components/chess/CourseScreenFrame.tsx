import type { ReactNode } from 'react'
import { Languages } from 'lucide-react'
import { I18nProvider } from '@/i18n/client'
import type { CourseScreen } from '@/lib/course-language'
import { CourseLanguageProvider } from './CourseLanguage'

// Everything inside speaks the course language: the Client Components below read it from
// this provider instead of the root one, so buttons, counters, the coach and the notation
// toggle follow the course. The menu around it (AppShell) stays in the interface language.
export function CourseScreenFrame({ screen, children }: { screen: CourseScreen; children: ReactNode }) {
  return (
    <I18nProvider locale={screen.locale} messages={screen.t}>
      <CourseLanguageProvider language={screen.locale}>
        <div lang={screen.locale} className="flex-1 flex flex-col">
          {screen.notice && (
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
    </I18nProvider>
  )
}
