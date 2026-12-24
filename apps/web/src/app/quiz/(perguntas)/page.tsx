import type { Metadata } from 'next'
import { STYLE_ARCHETYPES, isGuestEmail, type StyleArchetype } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { bookOffer } from '@/lib/book-offer'
import { loadBook } from '@/lib/load-arrival'
import { quizBook } from '@/lib/quiz-book'
import { getSession } from '@/lib/session'
import { previewMetadata } from '@/lib/site-metadata'
import { getI18n } from '@/i18n/server'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { cleanCardName } from '@/lib/style-card'
import { DiagnosisHeader } from '../../diagnostico/DiagnosisHeader'
import { StyleQuiz, type QuizBooks } from '../StyleQuiz'

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getI18n()
  return previewMetadata({ title: t.quiz.meta.title, description: t.quiz.meta.description, image: '/quiz/imagem', locale })
}

// The book of each result, read once here so the result shows at once. Without the catalog the
// quiz still works and the result just names no book.
async function books(locale: Locale, t: Messages): Promise<QuizBooks> {
  const catalog = await apiClient.openings.findAll().catch(() => [])
  const entries = await Promise.all(
    STYLE_ARCHETYPES.map(async (style): Promise<[StyleArchetype, QuizBooks[StyleArchetype]]> => {
      const pick = quizBook(catalog, style, locale)
      const book = pick && (await loadBook(pick.course.slug).catch(() => null))
      return [style, pick && book ? { book: bookOffer(book, locale, t), reason: pick.reason, href: pick.lesson ?? `/openings/${pick.course.slug}`, playable: pick.lesson !== undefined } : null]
    }),
  )
  return Object.fromEntries(entries) as QuizBooks
}

// In a group of its own so that its loading.tsx does not wrap the shared card (carta/), where it
// would turn a 404 into a 200.
// Open to visitors: the result is kept in this browser, and on the profile with an account.
export default async function QuizPage() {
  const [session, { t, locale }] = await Promise.all([getSession(), getI18n()])
  const firstName = session && !isGuestEmail(session.email) ? cleanCardName(session.name?.split(' ')[0]) : ''

  return (
    <div className="min-h-dvh bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-10">
        <StyleQuiz signedIn={session !== null} defaultName={firstName} books={await books(locale, t)} />
      </main>
    </div>
  )
}
