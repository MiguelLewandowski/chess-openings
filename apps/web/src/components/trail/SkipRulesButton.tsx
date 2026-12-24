'use client'

import { useRouter } from 'next/navigation'
import { skipRulesCookie } from '@/lib/trail'

// "I already know how the pieces move": remembered for this student; the page reads the trail again
// past the rules, which stay a click away beside the pawn.
export function SkipRulesButton({ userId, label }: { userId: string; label: string }) {
  const router = useRouter()
  return (
    <button
      type="button"
      onClick={() => {
        document.cookie = skipRulesCookie(userId)
        router.refresh()
      }}
      className="link-pen w-fit text-left text-body leading-9 whitespace-nowrap"
    >
      {label}
    </button>
  )
}
