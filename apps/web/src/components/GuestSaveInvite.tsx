import Link from 'next/link'

// At the end of a guest's lesson, the moment the progress is worth something: one line saying
// where it is and the way to keep it. The way on stays the page's only button. Signing up from a
// guest session turns the guest into the account, progress and all.
export function GuestSaveInvite({
  t,
  next,
}: {
  t: { saveBody: string; save: string }
  // Where the new account lands: back on the course.
  next: string
}) {
  return (
    <p className="mt-2 border-t border-paper-edge pt-2 text-caption leading-snug text-ink-600">
      {t.saveBody}{' '}
      <Link href={`/register?next=${encodeURIComponent(next)}`} className="link-pen font-semibold">
        {t.save}
      </Link>
    </p>
  )
}
