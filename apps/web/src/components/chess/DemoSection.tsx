'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Eye, RefreshCcw } from 'lucide-react'
import { practiceQuality, practiceXp } from '@chess-openings/domain'
import { useGameStore, type ExerciseMove, type SessionMode } from '@/store/GameStore'
import { Button, Card } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { formatDayList, reviewSchedule } from '@/lib/review-schedule'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import Board from './Board'
import BoardFrame from './BoardFrame'
import CoachConsole from './CoachConsole'

type DemoComments = Messages['home']['demo']['comments']

// The start of the Bishop's Opening, as the lesson in the catalog teaches it. The demo is not a
// course, so its comments are interface text, in the visitor's language.
function demoLine(comments: DemoComments): ExerciseMove[] {
  return [
    {
      id: 'd1', san: 'e4', parentId: null, isOpponentResponse: false,
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      coachInsights: { comment: comments.e4 },
      visualMarkers: null,
    },
    {
      id: 'd2', san: 'e5', parentId: 'd1', isOpponentResponse: true,
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      coachInsights: { comment: comments.e5 },
      visualMarkers: null,
    },
    {
      id: 'd3', san: 'Bc4', parentId: 'd2', isOpponentResponse: false,
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2',
      coachInsights: { comment: comments.bc4 },
      visualMarkers: { arrows: ['Gc4f7'], circles: ['Gf7'] },
    },
    {
      id: 'd4', san: 'Nf6', parentId: 'd3', isOpponentResponse: true,
      fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
      coachInsights: { comment: comments.nf6 },
      visualMarkers: { arrows: ['Rf6e4'], circles: [] },
    },
    {
      id: 'd5', san: 'd3', parentId: 'd4', isOpponentResponse: false,
      fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/3P4/PPP2PPP/RNBQK1NR b KQkq - 0 3',
      coachInsights: { comment: comments.d3 },
      visualMarkers: { arrows: ['Gd3e4'], circles: [] },
    },
  ]
}

// The practice replays the line without its comments, like the lessons do.
const withoutComments = (line: ExerciseMove[]) => line.map((move) => ({ ...move, coachInsights: null, visualMarkers: null }))

// The lesson flow without an account, as the landing page's hero: the board on one side and, on
// the other, the page's own words (`intro`), the coach and the way in (`actions`). The same
// watch-then-practice a real lesson runs, and the same scoring rule at the end.
export default function DemoSection({ intro, actions, caption }: { intro: ReactNode; actions: ReactNode; caption?: string }) {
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
    <Card aria-busy className="h-64 animate-pulse bg-surface-sunken" />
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

  // Phone: words, board, coach, actions. From lg the board takes the left and the words sit
  // above the coach on the right, so the first screen is the lesson itself.
  return (
    <section
      id="demo"
      aria-label={t.home.demo.label}
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 lg:pt-10 pb-16 sm:pb-20 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-6 lg:items-start"
    >
      <div className="lg:col-start-8 lg:col-span-5 lg:row-start-1">{intro}</div>
      <div className="lg:col-start-1 lg:col-span-7 lg:row-start-1 lg:row-span-2">
        <BoardFrame className="w-full max-w-[600px] lg:max-w-[min(600px,calc(100dvh-8.5rem))] mx-auto aspect-square">
          <Board />
        </BoardFrame>
        {caption && <p className="mt-3 text-center font-display italic text-[15px] text-ink-500">{caption}</p>}
      </div>
      <div className="lg:col-start-8 lg:col-span-5 lg:row-start-2 flex flex-col gap-5">
        {panel}
        {actions}
      </div>
    </section>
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
      <h2 className="font-display font-semibold text-[26px] text-ink-900 leading-tight">
        {quality === 5 ? text.perfect : passed ? text.passed : text.failed}
      </h2>
      <p className="text-[14px] text-ink-500 mt-1">
        {format(text.summary, {
          mistakes: mistakes === 0 ? text.noMistakes : plural(locale, mistakes, text.mistakes),
          hints: hints === 0 ? text.noHints : plural(locale, hints, text.hints),
          quality,
          xp: practiceXp(quality),
        })}
      </p>

      <p className="mt-4 text-[15px] text-ink-700 leading-relaxed">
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
