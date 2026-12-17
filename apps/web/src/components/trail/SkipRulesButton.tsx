'use client'

import { useRouter } from 'next/navigation'
import { skipRulesCookie } from '@/lib/trail'
import { buttonClasses } from '@/components/ui'

// "Skip to phase 1": remembered for this student; the page reads the trail again with the rules
// skipped, so "Continue" starts at phase 1. The rules stay listed for whoever wants them.
export function SkipRulesButton({ userId, label }: { userId: string; label: string }) {
  const router = useRouter()
  return (
    <button
      type="button"
      onClick={() => {
        document.cookie = skipRulesCookie(userId)
        router.refresh()
      }}
      className={buttonClasses({ variant: 'secondary', size: 'md' })}
    >
      {label}
    </button>
  )
}
