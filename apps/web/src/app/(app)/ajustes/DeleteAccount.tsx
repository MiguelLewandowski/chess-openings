'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteAccountAction } from '@/app/actions/account.actions'
import { AuthField } from '@/components/auth/AuthField'
import { FormError } from '@/components/auth/FormParts'
import { Button } from '@/components/ui'
import { useI18n } from '@/i18n/client'

// The first click only opens the warning; what deletes is the second, with the password when the
// account has one.
export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const { t: messages } = useI18n()
  const t = messages.settings.data
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const close = () => {
    setOpen(false)
    setError('')
  }

  const remove = (formData: FormData) => {
    setError('')
    startTransition(async () => {
      const failure = await deleteAccountAction(formData).catch(() => ({ error: t.failed }))
      if (failure) {
        setError(failure.error)
        return
      }
      // The sound, the notation, the last chess username: the account's traces in this browser.
      try {
        window.localStorage.clear()
      } catch {
        // Storage blocked: there was nothing kept.
      }
      router.replace('/login?conta=apagada')
    })
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="cursor-pointer text-body leading-9 font-semibold text-danger underline underline-offset-4 hover:no-underline">
        {t.remove}
      </button>
    )
  }
  return (
    <form action={remove} className="nb-clear my-[18px] basis-full space-y-4 *:max-w-[420px]">
      <p className="text-body leading-snug text-ink-900">{t.warning}</p>
      <FormError message={error} />
      {hasPassword && <AuthField label={t.password} name="password" type="password" autoComplete="current-password" required autoFocus />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="danger" disabled={pending}>
          {t.confirm}
        </Button>
        <Button type="button" variant="secondary" className="scroll-mb-28" disabled={pending} onClick={close} autoFocus={!hasPassword}>
          {t.cancel}
        </Button>
      </div>
    </form>
  )
}
