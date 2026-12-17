'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Eye, RefreshCcw } from 'lucide-react'
import { practiceQuality, practiceXp } from '@chess-openings/domain'
import { useGameStore, type SessionMode } from '@/store/GameStore'
import { Button, Card } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { formatDayList, reviewSchedule } from '@/lib/review-schedule'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import Board from './Board'
import BoardFrame from './BoardFrame'
import CoachConsole from './CoachConsole'
import { demoLine, withoutComments } from './demo-line'
import { DEMO_BOARD_COLUMN, DEMO_BOARD_FRAME, DEMO_CAPTION, DEMO_PANEL_COLUMN, DEMO_PANEL_WAITING } from './demo-layout'

// The demo's live half: the board and, beside it, the coach. The same watch-then-practice a real
// lesson runs, and the same scoring rule at the end. DemoSection loads it (chessground, chess.js
// and the game store with it) only when the board comes near the screen; until then DemoStill
// stands in with this component's own first frame.
export default function DemoLesson({ actions, caption }: { actions: ReactNode; caption?: string }) {
  const { t } = useI18n()
  const [mode, setMode] = useState<SessionMode>('watch')
  const line = useMemo(() => demoLine(t.home.demo.comments), [t])
  const setupExercise = useGameStore((s) => s.setupExercise)
  const status = useGameStore((s) => s.status)
  const ready = useGameStore((s) => s.exerciseId === `demo-${mode}` && s.mode === mode)

  useEffect(() => {
    setupExercise(ChessWrapper.STARTING_FEN, mode === 'watch' ? line : withoutComments(line), {
      exerciseId: `demo-${mode}`,
      mode,
    })
  }, [mode, line, setupExercise])

  const panel = !ready ? (
    <Card aria-busy className={DEMO_PANEL_WAITING} />
  ) : mode === 'practice' && status === 'completed' ? (
    <DemoResult onRewatch={() => setMode('watch')} />
  ) : (
    <CoachConsole
      nextLessonUrl="/register"
      nextLabel={t.home.demo.createAccount}
      onStartPractice={() => setMode('practice')}
      onRewatch={() => setMode('watch')}
    />
  )

  return (
    <>
      <div className={DEMO_BOARD_COLUMN}>
        <BoardFrame className={DEMO_BOARD_FRAME}>
          <Board />
        </BoardFrame>
        {caption && <p className={DEMO_CAPTION}>{caption}</p>}
      </div>
      <div className={DEMO_PANEL_COLUMN}>
        {panel}
        {actions}
      </div>
    </>
  )
}

function DemoResult({ onRewatch }: { onRewatch: () => void }) {
  const { t, locale } = useI18n()
  const text = t.home.demo
  const mistakes = useGameStore((s) => s.mistakes)
  const pieceHints = useGameStore((s) => s.pieceHints)
  const revealedMoves = useGameStore((s) => s.revealedMoves)
  const restartExercise = useGameStore((s) => s.restartExercise)

  // The same rule the app applies to a real practice run.
  const quality = practiceQuality({ mistakes, pieceHints, revealedMoves })
  const passed = quality >= 3
  const hints = pieceHints + revealedMoves
  const [before, after] = text.wouldReturn.split('{days}')

  return (
    <Card className="rise-in p-5 sm:p-6">
      <h2 className="font-display font-semibold text-title text-ink-900 leading-tight">
        {quality === 5 ? text.perfect : passed ? text.passed : text.failed}
      </h2>
      <p className="text-caption text-ink-500 mt-1">
        {format(text.summary, {
          mistakes: mistakes === 0 ? text.noMistakes : plural(locale, mistakes, text.mistakes),
          hints: hints === 0 ? text.noHints : plural(locale, hints, text.hints),
          quality,
          xp: practiceXp(quality),
        })}
      </p>

      <p className="mt-4 text-caption text-ink-700 leading-relaxed">
        {passed ? (
          <>
            {before}
            <span className="moves text-ink-900">{formatDayList(reviewSchedule(quality, 4), locale, t.home.schedule.days)}</span>
            {after}
          </>
        ) : (
          text.wouldRepeat
        )}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={restartExercise}>
          <RefreshCcw className="w-4 h-4" aria-hidden />
          {text.tryAgain}
        </Button>
        <Button variant="secondary" onClick={onRewatch}>
          <Eye className="w-4 h-4" aria-hidden />
          {text.rewatch}
        </Button>
      </div>
    </Card>
  )
}
