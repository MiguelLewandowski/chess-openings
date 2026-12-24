'use client'

import { useState, useSyncExternalStore } from 'react'
import { buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'

const never = () => () => {}
// The share sheet of a phone or tablet. On a computer the sheet is a detour: there, the link.
const hasShareSheet = () => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches

/** Shares the permanent page (the phone's own sheet, or the link copied) and saves the picture. */
export function ShareActions({
  path,
  title,
  imageHref,
  fileName,
  className,
}: {
  path: string
  title: string
  imageHref: string
  fileName: string
  className?: string
}) {
  const { t } = useI18n()
  const text = t.diagnosis.visual
  const canShare = useSyncExternalStore(never, hasShareSheet, () => false)
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const url = () => new URL(path, window.location.origin).toString()

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url())
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  async function share() {
    try {
      await navigator.share({ title, url: url() })
    } catch (error) {
      // Closing the sheet is a choice; anything else falls back to the link.
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copyLink()
    }
  }

  const copied = copy === 'copied' ? text.linkCopied : null
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <button type="button" onClick={canShare ? share : copyLink} className={buttonClasses({ variant: 'secondary' })}>
        {copied ?? (canShare ? text.share : text.copyLink)}
      </button>
      <a href={imageHref} download={fileName} className={buttonClasses({ variant: 'ghost' })}>
        {text.downloadImage}
      </a>
      <p className={cn('basis-full text-caption text-ink-600', copy !== 'failed' && 'sr-only')} aria-live="polite">
        {copy === 'failed' ? text.copyFailed : copied}
      </p>
    </div>
  )
}
