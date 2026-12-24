import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { NotebookSheet, RULED_SHEET, SheetAction, SheetTitle } from './Notebook'

// A page with nothing on it but a sentence and one way out: a broken link, a page that failed.
export function MessageSheet({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <main className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8">
      <NotebookSheet className={cn('mx-auto max-w-[860px] sm:min-h-[324px]', RULED_SHEET)}>
        <SheetTitle className="nb-clear">{title}</SheetTitle>
        <p className="max-w-[46ch] text-[18px] leading-9 text-ink-700 sm:text-[20px]">{detail}</p>
        <SheetAction>{children}</SheetAction>
      </NotebookSheet>
    </main>
  )
}
