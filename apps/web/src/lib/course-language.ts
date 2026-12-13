import type { Language } from '@chess-openings/domain'
import { messagesFor, type Messages } from '@/i18n/messages'
import type { Locale } from '@/i18n/locales'

// One language per screen. A course is written in one language; its screens (track, lesson,
// practice, cards, path choice) speak it from the title to the buttons, so a Portuguese course
// seen with the interface in English never shows "Start lesson" next to "cavalo para c6".
// Only the app's own frame (the menu) stays in the interface language, and so does the notice
// that says the course is in another one.
export interface CourseScreen {
  locale: Locale
  t: Messages
  // "This course is in Portuguese", in the interface language; null when they match.
  notice: string | null
  interfaceLocale: Locale
}

export function courseScreen(interfaceLocale: Locale, courseLanguage: Language): CourseScreen {
  return {
    locale: courseLanguage,
    t: messagesFor(courseLanguage),
    notice:
      courseLanguage === interfaceLocale ? null : messagesFor(interfaceLocale).common.courseLanguage.notice[courseLanguage],
    interfaceLocale,
  }
}

// The gallery and the profile list the courses of the interface language; the others go to a
// section of their own at the end ("In other languages"), never mixed with them.
export function splitByLanguage<T extends { language: Language }>(items: readonly T[], locale: Locale): { own: T[]; others: T[] } {
  return {
    own: items.filter((item) => item.language === locale),
    others: items.filter((item) => item.language !== locale),
  }
}

// The other courses by language, so each group is written in its own.
export function groupByLanguage<T extends { language: Language }>(items: readonly T[]): { language: Language; items: T[] }[] {
  const groups: { language: Language; items: T[] }[] = []
  for (const item of items) {
    const group = groups.find((g) => g.language === item.language)
    if (group) group.items.push(item)
    else groups.push({ language: item.language, items: [item] })
  }
  return groups
}
