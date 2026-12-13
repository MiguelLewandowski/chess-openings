'use client'

import { useState } from 'react'
import { buttonClasses } from '@/components/ui'
import { VISUAL_COPY } from '@/lib/diagnosis-visual-copy'

/** "Baixar imagem" (the portrait card, made on the server) and "Copiar link" (the permanent page). */
export function ShareActions({ path, imageHref, fileName }: { path: string; imageHref: string; fileName: string }) {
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
    <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-2.5">
      <a href={imageHref} download={fileName} className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
        {VISUAL_COPY.downloadImage}
      </a>
      <button type="button" onClick={copyLink} className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
        {copy === 'copied' ? VISUAL_COPY.linkCopied : VISUAL_COPY.copyLink}
      </button>
      <p className="text-[13px] text-ink-500 sm:ml-2" aria-live="polite">
        {copy === 'failed' ? VISUAL_COPY.copyFailed : VISUAL_COPY.publicDataOnly}
      </p>
    </div>
  )
}
