'use client'

import { useState, type ReactNode } from 'react'
import { buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'

/** "Baixar imagem" (the portrait card, made on the server) and "Copiar link" (the permanent page). */
export function ShareActions({
  path,
  imageHref,
  fileName,
  children,
}: {
  path: string
  imageHref: string
  fileName: string
  // The primary action of the page (the course), first in the row.
  children?: ReactNode
}) {
  const { t } = useI18n()
  const text = t.diagnosis.visual
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString())
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
      {children}
      <a href={imageHref} download={fileName} className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
        {text.downloadImage}
      </a>
      <button type="button" onClick={copyLink} className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
        {copy === 'copied' ? text.linkCopied : text.copyLink}
      </button>
      <p className="text-caption text-ink-500 sm:basis-full" aria-live="polite">
        {copy === 'failed' ? text.copyFailed : null}
      </p>
    </div>
  )
}
