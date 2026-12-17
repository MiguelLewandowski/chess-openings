import Link from 'next/link'
import { buttonClasses } from '@/components/ui'

// At the end of a guest's lesson, the moment the progress is worth something: the invitation to
// keep it. Skippable by design (the next lesson is right beside it), as Duolingo does before
// any hard wall. Signing up from a guest session turns the guest into the account, progress and all.
export function GuestSaveInvite({
  t,
  next,
}: {
  t: { saveTitle: string; saveBody: string; save: string }
  // Where the new account lands: back on the course.
  next: string
}) {
  return (
    <aside aria-labelledby="guest-save" className="mt-5 max-w-[60ch] rounded-[10px] border border-accent-soft bg-accent-subtle p-4">
      <h3 id="guest-save" className="font-display font-semibold text-[20px] leading-snug text-ink-900">
        {t.saveTitle}
      </h3>
      <p className="mt-1 text-[16px] leading-relaxed text-ink-600">{t.saveBody}</p>
      <Link href={`/register?next=${encodeURIComponent(next)}`} className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-3 w-full sm:w-auto' })}>
        {t.save}
      </Link>
    </aside>
  )
}
