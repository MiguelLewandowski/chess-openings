import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { buttonClasses } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { getI18n } from '@/i18n/server'
import { plural } from '@/i18n/format'
import { OpenPreview } from './OpenPreview'

// The address is the secret: it stays out of the search engines, and the title out of the shared card.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.courses.preview.title, robots: { index: false, follow: false } }
}

// The secret link of a draft, sent to the teacher: names the course and opens it, with no account.
export default async function PreviewPage({ params }: { params: Promise<{ segredo: string }> }) {
  const [{ segredo }, { t, locale }] = await Promise.all([params, getI18n()])
  const text = t.courses.preview
  const preview = await apiClient.previews.look(segredo)

  if (!preview) {
    return (
      <AuthScreen title={text.invalidTitle} lead={text.invalid}>
        <Link href="/" className={buttonClasses({ variant: 'secondary' })}>
          {text.home}
        </Link>
      </AuthScreen>
    )
  }
  // The same link after the course is out: its ordinary page.
  if (preview.status === 'PUBLISHED') redirect(`/openings/${preview.course}`)

  return (
    <AuthScreen title={text.title} lead={text.lead}>
      <p lang={preview.language} className="font-display text-title font-semibold leading-[1.08] text-ink-900 [overflow-wrap:anywhere]">
        {preview.name}
      </p>
      <p className="mt-1 text-body text-ink-600">{plural(locale, preview.lessonCount, t.courses.admin.lessons)}</p>
      <OpenPreview previewKey={segredo} />
    </AuthScreen>
  )
}
