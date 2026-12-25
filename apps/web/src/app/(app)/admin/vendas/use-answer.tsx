'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

const REFRESH_MS = 4000

type Message = { ok: boolean; text: string }

export function useAnswer() {
  const router = useRouter()
  const [message, setMessage] = useState<Message | null>(null)
  const [pending, startTransition] = useTransition()
  // Refreshed after a refusal too: it often means the numbers on the page are old.
  const run = (change: () => Promise<Message>) =>
    startTransition(async () => {
      setMessage(await change())
      router.refresh()
    })
  const feedback = message && (
    <p role={message.ok ? 'status' : 'alert'} className={`text-caption font-medium ${message.ok ? 'text-success-strong' : 'text-danger'}`}>
      {message.text}
    </p>
  )
  return { run, pending, feedback }
}

// While money or e-mails are on their way out, the page follows them.
export function Following({ text }: { text: string }) {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [router])
  return <p role="status">{text}</p>
}
