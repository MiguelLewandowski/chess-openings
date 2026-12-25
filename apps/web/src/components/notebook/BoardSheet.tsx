import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { NotebookSheet, RULED_SHEET, SheetTitle } from './Notebook'

// A page of the notebook with one board: the words and the button at the left, the board at the
// right. On a phone the board comes between what the page says and its button.
export function BoardSheet({ head, board, children, foot, phoneRoom }: {
  head: ReactNode
  board: ReactNode
  children: ReactNode
  foot?: ReactNode
  // The board's side on a phone, as a class that sets `--room`: what is left of the screen once
  // the rest of the page has its place.
  phoneRoom: string
}) {
  return (
    <main className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className={cn('mx-auto max-w-[1180px] max-sm:pb-1 lg:min-h-[calc(100dvh-4rem)]', RULED_SHEET)}>
        <div className="grid grid-cols-1 gap-x-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr]">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">{head}</div>
          {board && (
            <div
              className={cn(
                'mt-3 max-sm:mx-auto sm:[--room:clamp(280px,100dvh-300px,520px)] lg:[--room:min(100dvh-17rem,40cqw,620px)] lg:col-start-2 lg:row-start-1 lg:row-span-2',
                // With its margin, whole lines of the sheet: the words under it stay on the rules.
                'w-(--room) supports-[width:round(down,1px,1px)]:w-[calc(round(down,var(--room),36px)-12px)]',
                phoneRoom,
              )}
            >
              {board}
            </div>
          )}
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">{children}</div>
        </div>
        {foot}
      </NotebookSheet>
    </main>
  )
}

// The sentence beside a board: it breaks in two lines, and hides the rule between them.
export function BoardSheetTitle({ children }: { children: ReactNode }) {
  return <SheetTitle className="nb-clear max-sm:text-[30px] lg:min-h-[109px] lg:max-w-[7em] lg:pt-0">{children}</SheetTitle>
}

export function BoardSheetDetail({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('max-w-[46ch] text-[18px] leading-9 text-ink-700 sm:text-[20px]', className)}>{children}</p>
}
