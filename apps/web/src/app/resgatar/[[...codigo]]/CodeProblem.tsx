import Link from 'next/link'
import { CodeHelp } from '@/components/course/CodeHelp'
import { CodeForm } from '@/components/course/CodeForm'
import { buttonClasses } from '@/components/ui'
import { switchAccount } from '@/app/actions/access.actions'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { accountHref, type RedeemErrorCode } from '@/lib/course-access'

const PROBLEM = {
  ACCESS_CODE_INVALID: 'unknown',
  ACCESS_CODE_EXPIRED: 'expired',
  ACCESS_CODE_EXHAUSTED: 'used',
  ACCESS_CODE_REFUNDED: 'refunded',
  // A guest never gets here: the page asks for the account first.
  GUEST_CANNOT_REDEEM: 'failed',
  TOO_MANY: 'busy',
  UNKNOWN: 'failed',
} as const satisfies Record<RedeemErrorCode, keyof Messages['access']['redeem']['problems']>

/** Why a code did not open the course, in one sentence, and the one thing to do about it. */
export function CodeProblem({ reason, code, email, t }: { reason: RedeemErrorCode; code: string; email: string | null; t: Messages['access']['redeem'] }) {
  const problem = PROBLEM[reason]
  const { title, body } = t.problems[problem]
  // Whoever spent the code has the course in the account that spent it.
  const elsewhere = problem === 'used' || problem === 'expired'
  // Waiting is all there is to do about these two; for the others there is someone to write to.
  const wait = problem === 'busy' || problem === 'failed'
  return (
    <div className="w-full max-w-md">
      <h1 className="font-display text-title font-medium leading-tight text-ink-900 text-balance">{title}</h1>
      <p className="mt-2 text-body leading-snug text-ink-700">{body}</p>
      {email && elsewhere && <p className="mt-2 text-body leading-snug text-ink-700 [overflow-wrap:anywhere]">{format(t.signedInAs, { email })}</p>}
      {!wait && (
        <p className="mt-2 text-body leading-snug text-ink-700">
          <CodeHelp text={problem === 'refunded' ? t.helpMistake : t.help} code={code} subject={t.helpSubject} />
        </p>
      )}
      <div className="mt-6">
        {problem === 'unknown' || wait ? (
          <CodeForm typed={code} t={t} />
        ) : (
          <>
            {!elsewhere ? null : email ? (
              <form action={switchAccount.bind(null, code)}>
                <button type="submit" className={buttonClasses({ size: 'lg', className: 'w-full' })}>
                  {t.otherAccount}
                </button>
              </form>
            ) : (
              <Link href={accountHref('login', code)} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
                {t.signIn}
              </Link>
            )}
            <Link href="/resgatar" className="mt-3 inline-block py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
              {t.otherCode}
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
