import { CodeForm } from '@/components/course/CodeForm'
import type { Messages } from '@/i18n/messages'

// The block of a paid course that is not sold on a site: what is closed, and where the code goes.
export function UnlockCourse({ description, t }: { description: string; t: Messages['access'] }) {
  return (
    <section aria-labelledby="unlock-course-title" className="border-t border-border-default pt-8">
      <h2 id="unlock-course-title" className="font-display text-title font-medium leading-tight text-ink-900">
        {t.unlock.title}
      </h2>
      <p className="mt-2 mb-6 max-w-[62ch] text-body leading-relaxed text-ink-700">{description}</p>
      <CodeForm t={t.redeem} />
    </section>
  )
}
