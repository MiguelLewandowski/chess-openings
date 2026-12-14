import type { Metadata } from 'next'
import { isGuestEmail } from '@chess-openings/domain'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { cleanCardName } from '@/lib/style-card'
import { DiagnosisHeader } from '../diagnostico/DiagnosisHeader'
import { StyleQuiz } from './StyleQuiz'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.quiz.meta.title, description: t.quiz.meta.description }
}

// Open to visitors: the result is kept in this browser, and on the profile with an account.
export default async function QuizPage() {
  const [session, { t }] = await Promise.all([getSession(), getI18n()])
  const firstName = session && !isGuestEmail(session.email) ? cleanCardName(session.name?.split(' ')[0]) : ''

  return (
    <div className="diag-a min-h-screen bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} text={t.diagnosis.page} />
      <main className="max-w-[1160px] mx-auto px-5 sm:px-6 pt-6 sm:pt-8 pb-20">
        <StyleQuiz signedIn={session !== null} defaultName={firstName} />
      </main>
    </div>
  )
}
