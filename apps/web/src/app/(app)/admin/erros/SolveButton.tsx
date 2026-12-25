'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui'
import { solveError } from '@/app/actions/app-error.actions'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

export function SolveButton({ id, what }: { id: string; what: string }) {
  const text = useI18n().t.appErrors
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  return (
    <div>
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        aria-label={format(text.solveOf, { what })}
        onClick={() => startTransition(async () => setFailed(!(await solveError(id)).ok))}
      >
        {text.solve}
      </Button>
      {failed && (
        <p role="alert" className="mt-2 text-body text-danger">
          {text.failed}
        </p>
      )}
    </div>
  )
}
