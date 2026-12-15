'use client'

import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useI18n } from '@/i18n/client'
import { DEMO_BOARD_COLUMN, DEMO_BOARD_FRAME, DEMO_CAPTION, DEMO_PANEL_COLUMN, DEMO_PANEL_WAITING } from './demo-layout'

// The board, chessground, chess.js and the game store: most of the landing's script, for a part
// of the page below the first screen. It loads when the board comes this close to the screen.
const DemoLesson = lazy(() => import('./DemoLesson'))
const NEAR = '0px 0px 200px 0px'

// The lesson flow without an account, on the landing page: the board on one side and, on the
// other, the page's own words (`intro`), the coach and the way in (`actions`).
export default function DemoSection({ intro, actions, caption }: { intro: ReactNode; actions: ReactNode; caption?: string }) {
  const { t } = useI18n()
  const boardRef = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const board = boardRef.current
    if (!board) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        setNear(true)
      },
      { rootMargin: NEAR },
    )
    observer.observe(board)
    return () => observer.disconnect()
  }, [])

  const still = <DemoStill caption={caption} actions={actions} boardRef={boardRef} />

  return (
    <section
      id="demo"
      aria-label={t.home.demo.label}
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 lg:pt-10 pb-16 sm:pb-20 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-6 lg:items-start"
    >
      <div className="lg:col-start-8 lg:col-span-5 lg:row-start-1">{intro}</div>
      {near ? (
        <Suspense fallback={still}>
          <DemoLesson caption={caption} actions={actions} />
        </Suspense>
      ) : (
        still
      )}
    </section>
  )
}

// DemoLesson's first frame, without its script: the walnut frame around an empty board and the
// coach's waiting card. The server renders this, so it must match DemoLesson at rest exactly
// (DemoSection.test checks it).
export function DemoStill({
  actions,
  caption,
  boardRef,
}: {
  actions: ReactNode
  caption?: string
  boardRef?: React.Ref<HTMLDivElement>
}) {
  return (
    <>
      <div ref={boardRef} className={DEMO_BOARD_COLUMN}>
        {/* BoardFrame and Board at rest. */}
        <div className={cn('relative rounded-[10px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)', DEMO_BOARD_FRAME)}>
          <div className="relative h-full w-full overflow-hidden rounded-[7px]">
            <div className="flex flex-col items-center w-full h-full bg-surface-card">
              <div className="w-full h-full mx-auto" />
            </div>
          </div>
        </div>
        {caption && <p className={DEMO_CAPTION}>{caption}</p>}
      </div>
      <div className={DEMO_PANEL_COLUMN}>
        <Card aria-busy className={DEMO_PANEL_WAITING} />
        {actions}
      </div>
    </>
  )
}
