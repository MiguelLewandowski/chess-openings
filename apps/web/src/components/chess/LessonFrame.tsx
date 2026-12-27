'use client'

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type SyntheticEvent } from 'react'
import { useLineEnded } from '@/hooks/useLineEnded'
import { isRefuted, useGameStore } from '@/store/GameStore'
import { useBackCloses } from '@/hooks/useBackCloses'
import { mainLine, linePosition } from '@/lib/lesson-reader'
import { movesBehind } from '@/lib/look-back'
import { cn } from '@/lib/cn'
import Board from './Board'
import BoardFrame from './BoardFrame'
import { BoardResizeHandle } from './BoardResizeHandle'
import type { LessonPlace } from './LessonSheet'
import { LookBackContext, type LookBackFrom } from './LookBackContext'
import './lesson.css'

// Needed only once there is a move behind: it stays out of the first load.
const loadLookBack = () => import('./LookBack').then((file) => file.LookBack)
type LookBackPage = Awaited<ReturnType<typeof loadLookBack>>

// Where the ribbon starts and ends in each part of the lesson, in percent of the board's height.
const RIBBON = { open: [0, 0], known: [0, 0], play: [4, 58], offer: [58, 58], branch: [58, 64], recall: [64, 98], train: [100, 100], close: [100, 100] } as const
const RIBBON_ALONE = [6, 94] as const

// The lesson's screen: the board, the ribbon that tells how far the line goes and the page
// (`children`, drawn by LessonSession). It never scrolls; on a phone the page sits under the board.
// `first`: what stands on the board until the script opens the exercise.
// `recallOnly`: a review or a card, whose page opens from memory.
// `embedded`: inside another page (the landing), which gives it its height and keeps its own keys.
export function LessonFrame({ children, first, notice = false, recallOnly = false, embedded = false, className }: { children: ReactNode; first?: ReactNode; notice?: boolean; recallOnly?: boolean; embedded?: boolean; className?: string }) {
  const sheet = useRef<HTMLElement>(null)
  // Before the script opens the exercise, the part is the one the page is drawn for.
  const part = useGameStore((s) => (s.exerciseId ? s.step : recallOnly ? 'recall' : embedded ? 'play' : 'open'))
  const status = useGameStore((s) => s.status)
  const step = useLineEnded() ? 'close' : part
  // What is offered after memory is already past the line.
  const recalled = useGameStore((s) => s.todo !== null)
  // A card, too, stops after a move to be read.
  const watching = useGameStore((s) => s.card) || part !== 'recall'
  const refuted = useGameStore(isRefuted)
  // The hand is already on the board: while the page waits, a tap there is the green button.
  const looking = useGameStore((s) => s.back !== null)
  const waits = !looking && (refuted || (watching && (status === 'waiting' || (status === 'completed' && part !== 'recall') || part === 'known')))
  const still = looking || refuted || (watching && status !== 'idle' && status !== 'error')

  // A part of the lesson ends with a button that leaves the page: the focus stays in the sheet.
  const previous = useRef(step)
  useEffect(() => {
    if (previous.current === step) return
    previous.current = step
    if (document.activeElement === document.body) sheet.current?.focus({ preventScroll: true })
  }, [step])

  const [LookBack, setLookBack] = useState<LookBackPage | null>(null)
  useEffect(() => {
    // Without it the lesson goes on, only with no way to look back.
    loadLookBack().then((page) => setLookBack(() => page), () => {})
  }, [])
  const [place, setPlace] = useState<LessonPlace | null>(null)
  // A new move on the board draws the frame again, and the pages with it.
  useGameStore((s) => s.currentNodeId)
  const lookBack = useGameStore((s) => s.lookBack)
  const from: LookBackFrom = ({ place, page }) => {
    const last = LookBack && page !== 'details' ? movesBehind(useGameStore.getState(), page).at(-1) : undefined
    if (!last) return null
    return () => {
      setPlace(place)
      lookBack({ nodeId: last.id, until: last.id, whole: false })
    }
  }
  const comeBack = () => {
    sheet.current?.focus({ preventScroll: true })
    lookBack(null)
  }
  useBackCloses(looking, comeBack)

  const hold = (event: SyntheticEvent) => {
    if (still && !(event.target as HTMLElement).closest('[data-board-resize]')) event.stopPropagation()
  }
  const tap = (event: MouseEvent) => {
    if (waits && !(event.target as HTMLElement).closest('[data-board-resize]')) sheet.current?.querySelector<HTMLElement>('[data-onward]')?.click()
  }

  return (
    <section className={cn('ls', className)} data-drawer data-notice={notice || undefined} data-embedded={embedded || undefined}>
      <div className="ls-book" data-step={looking ? 'play' : step} data-looking={looking || undefined}>
        <figure className="ls-board m-0" data-lesson-board data-tap={waits || undefined} onPointerDownCapture={hold} onMouseDownCapture={hold} onTouchStartCapture={hold} onClick={tap}>
          <BoardFrame inked className="ls-frame">
            {first}
            <Board />
          </BoardFrame>
          <BoardResizeHandle className="ls-grip" />
        </figure>
        <Ribbon step={recalled ? 'close' : step} recallOnly={recallOnly} />
        <section ref={sheet} className="ls-sheet" data-lesson-sheet tabIndex={-1}>
          {/* The page waits as the student left it: what was typed or opened in it is still there. */}
          <div className={looking ? 'hidden' : 'contents'} inert={looking}>
            <LookBackContext value={from}>{children}</LookBackContext>
          </div>
          {looking && LookBack && place && <LookBack place={place} onReturn={comeBack} />}
        </section>
      </div>
    </section>
  )
}

function Ribbon({ step, recallOnly }: { step: keyof typeof RIBBON; recallOnly: boolean }) {
  const share = useGameStore((s) => {
    const line = mainLine(s.exerciseMoves)
    const { current, total } = linePosition(line, s.currentNodeId)
    const known = linePosition(line, s.startNodeId).current
    return total > known ? Math.max(0, current - known) / (total - known) : 0
  })
  const [from, to] = step === 'recall' && recallOnly ? RIBBON_ALONE : RIBBON[step]
  return (
    <div className="ls-ribbon" aria-hidden>
      <i style={{ '--p': Math.round(from + (to - from) * share) } as CSSProperties} />
    </div>
  )
}
