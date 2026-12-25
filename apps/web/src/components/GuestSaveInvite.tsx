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
    <>
      <p className="ls-ask">{t.saveBody}</p>
      <Link href={`/register?next=${encodeURIComponent(next)}`} className="ls-link">
        {t.save}
      </Link>
    </>
  )
}
