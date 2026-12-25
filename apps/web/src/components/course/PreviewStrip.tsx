import type { ReactNode } from 'react'

/** The thin line over a draft. As tall as the language notice of a course screen, whose place it takes. */
export function PreviewStrip({ children }: { children: ReactNode }) {
  return (
    <div role="note" className="flex h-9 shrink-0 items-center justify-center border-b border-border-subtle bg-surface-sunken px-4 text-body leading-none text-ink-700">
      {children}
    </div>
  )
}
