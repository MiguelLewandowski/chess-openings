'use client'

import { useGameStore, type ExerciseMove, type GameStatus } from '@/store/GameStore'
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  Lightbulb,
  RefreshCcw,
  Star,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import type { ExerciseCompletion } from '@chess-openings/domain'
import { Button, buttonClasses, Card } from '@/components/ui'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { cn } from '@/lib/cn'
import { gameCopy } from '@/lib/coach-message'
import { formatNextReview } from '@/lib/profile'
import { practiceFeedback, type PracticeFeedback } from '@/lib/practice-feedback'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { GlossaryText } from './GlossaryText'
import { NotationToggle } from './NotationToggle'

function computeProgress(moves: ExerciseMove[], currentNodeId: string | null, status: GameStatus): number {
  if (status === 'completed') return 100
  if (moves.length === 0) return 0

  const depthFrom = (nodeId: string | null): number => {
    const children = moves.filter((m) => m.parentId === nodeId)
    return children.length === 0 ? 0 : 1 + Math.max(...children.map((c) => depthFrom(c.id)))
  }
  const totalDepth = depthFrom(null)

  let currentDepth = 0
  let current = moves.find((m) => m.id === currentNodeId)
  while (current) {
    currentDepth++
    current = moves.find((m) => m.id === current?.parentId)
  }

  return totalDepth > 0 ? Math.round((currentDepth / totalDepth) * 100) : 0
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

interface CoachConsoleProps {
  nextLessonUrl?: string
  nextLabel?: string
  // Lesson flow: the demonstration hands over to practice, and a finished practice can go
  // back to the demonstration. Reviews and cards pass neither: showing the line would give
  // the recall away.
  onStartPractice?: () => void
  onRewatch?: () => void
  // Signed-in practice: the run is recorded and the result screen shows what it earned.
  tracksProgress?: boolean
  // False for a tutorial: it pays XP but never comes back as a review, so the copy must not
  // promise one.
  reviewable?: boolean
}

export default function CoachConsole({
  nextLessonUrl = '/openings',
  nextLabel = 'Próxima lição',
  onStartPractice,
  onRewatch,
  tracksProgress = false,
  reviewable = true,
}: CoachConsoleProps) {
  const { comment, status, mode, playNextMove, playPreviousMove, exerciseMoves, currentNodeId, restartExercise } =
    useGameStore()
  const notation = useNotationStyle()

  useOpponentReveal()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') playNextMove()
      else if (e.key === 'ArrowLeft') playPreviousMove()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [playNextMove, playPreviousMove])

  if (mode === 'practice' && status === 'completed') {
    return (
      <PracticeResult
        comment={comment}
        tracksProgress={tracksProgress}
        reviewable={reviewable}
        nextLessonUrl={nextLessonUrl}
        nextLabel={nextLabel}
        onRestart={restartExercise}
        onRewatch={onRewatch}
      />
    )
  }

  const progress = computeProgress(exerciseMoves, currentNodeId, status)
  const watching = mode === 'watch'
  const stepLabel = onStartPractice || onRewatch ? `Passo ${watching ? 1 : 2} de 2` : `${progress}%`

  return (
    <Card className="flex flex-col h-full overflow-hidden">
      <div className="px-4 pt-3.5 pb-3 sm:px-5 sm:pt-4 border-b border-border-subtle">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display font-bold tracking-tight text-ink-900 flex items-center gap-2 text-[15px]">
            {watching ? (
              <Eye className="w-[18px] h-[18px] text-accent" aria-hidden />
            ) : (
              <Swords className="w-[18px] h-[18px] text-accent" aria-hidden />
            )}
            {watching ? 'Veja a linha' : 'Jogue de memória'}
          </h2>
          <NotationToggle />
        </div>

        <div className="mt-3 flex items-center gap-3">
          <div
            className="h-1.5 flex-1 bg-surface-sunken rounded-full overflow-hidden"
            role="progressbar"
            aria-label="Progresso na linha"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-accent rounded-full transition-[width] duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          {!watching && <RunCounters />}
          <span className="text-[12px] font-semibold text-ink-500 tabular-nums whitespace-nowrap">{stepLabel}</span>
        </div>
      </div>

      <div className="flex-1 p-4 sm:p-5 flex flex-col">
        <FeedbackPanel comment={formatMoves(comment, notation)} watching={watching} />

        {watching ? (
          <WatchControls
            status={status}
            canGoBack={Boolean(currentNodeId)}
            onPrevious={playPreviousMove}
            onNext={playNextMove}
            onReplay={restartExercise}
            onStartPractice={onStartPractice}
          />
        ) : (
          <PracticeControls status={status} reviewable={reviewable} onContinue={playNextMove} />
        )}

        {/* Not during practice: a free game from the current position would reveal the line. */}
        {watching && tracksProgress && <PlayFromHere className="mt-4 self-center" />}
      </div>
    </Card>
  )
}

// Only a verdict gets a title: on the student's turn the coach's line already says what to do.
const FEEDBACK_STYLE: Partial<Record<PracticeFeedback, { box: string; title: string; label: string }>> = {
  wrong: { box: 'bg-danger-soft border-danger/25', title: 'text-danger-strong', label: 'Não é esse lance' },
  correct: { box: 'bg-success-soft border-success/25', title: 'text-success-strong', label: 'Certo!' },
}

// The coach's words, and in practice the verdict on the last move above them. One box, so on a
// phone the answer to a move sits right under the board instead of in a separate pill.
function FeedbackPanel({ comment, watching }: { comment: string; watching: boolean }) {
  const feedback = useGameStore((s) =>
    practiceFeedback({
      status: s.status,
      mode: s.mode,
      hintLevel: s.hintLevel,
      currentNodeId: s.currentNodeId,
      moves: s.exerciseMoves,
    }),
  )
  const style = feedback && !watching ? FEEDBACK_STYLE[feedback] ?? null : null
  const Icon = feedback === 'wrong' ? XCircle : feedback === 'correct' ? CheckCircle2 : null

  return (
    <div
      aria-live="polite"
      className={cn(
        'flex-1 rounded-[10px] border px-4 py-3.5 sm:px-5 sm:py-4 transition-colors duration-200',
        style ? style.box : 'bg-surface-raised border-border-default',
      )}
    >
      {style && (
        <p className={cn('flex items-center gap-1.5 text-[13px] font-bold mb-1', style.title)}>
          {Icon && <Icon className="w-4 h-4" aria-hidden />}
          {style.label}
        </p>
      )}
      <p className={cn('text-[15px] leading-relaxed', feedback === 'wrong' ? 'text-danger-strong' : 'text-ink-700')}>
        <GlossaryText text={comment} />
      </p>
    </div>
  )
}

// Opens the current board in a free game against Stockfish, to try the position out.
function PlayFromHere({ className }: { className?: string }) {
  const fen = useGameStore((s) => s.fen)
  const playerColor = useGameStore((s) => s.playerColor)
  const pathname = usePathname()
  const query = new URLSearchParams({ fen, color: playerColor, from: pathname })

  return (
    <Link
      href={`/play?${query.toString()}`}
      className={cn(
        'inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent hover:text-accent-hover transition-colors',
        className,
      )}
    >
      <Cpu className="w-4 h-4" />
      Jogar desta posição contra o Stockfish
    </Link>
  )
}

function WatchControls({
  status,
  canGoBack,
  onPrevious,
  onNext,
  onReplay,
  onStartPractice,
}: {
  status: GameStatus
  canGoBack: boolean
  onPrevious: () => void
  onNext: () => void
  onReplay: () => void
  onStartPractice?: () => void
}) {
  if (status === 'completed') {
    return (
      <div className="mt-4 flex flex-col-reverse sm:flex-row gap-2">
        <Button variant="secondary" onClick={onReplay}>
          <RefreshCcw className="w-4 h-4" />
          Ver de novo
        </Button>
        {onStartPractice && (
          <Button onClick={onStartPractice} className="flex-1">
            Agora é sua vez
            <ArrowRight className="w-4 h-4" />
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          onClick={onPrevious}
          disabled={!canGoBack}
          size="icon"
          className="shrink-0"
          title="Lance anterior (seta esquerda)"
          aria-label="Lance anterior"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden />
        </Button>
        <Button onClick={onNext} className="flex-1" title="Próximo lance (seta direita)">
          Próximo lance
          <ChevronRight className="w-5 h-5" aria-hidden />
        </Button>
      </div>
      {onStartPractice && (
        <button
          onClick={onStartPractice}
          className="rounded-[6px] px-2 py-1 text-[13px] font-semibold text-ink-500 hover:text-ink-900 transition-colors self-center"
        >
          Já conheço a linha: ir para a prática
        </button>
      )}
    </div>
  )
}

function PracticeControls({
  status,
  reviewable,
  onContinue,
}: {
  status: GameStatus
  reviewable: boolean
  onContinue: () => void
}) {
  const hintLevel = useGameStore((s) => s.hintLevel)
  const requestHint = useGameStore((s) => s.requestHint)

  // Only the landing's blunder demo pauses on the opponent's move; lessons reply on their own.
  if (status === 'waiting') {
    return (
      <Button onClick={onContinue} className="mt-4 w-full">
        Continuar
        <ArrowRight className="w-5 h-5" />
      </Button>
    )
  }

  const label = hintLevel === 0 ? 'Dica: qual peça?' : hintLevel === 1 ? 'Mostrar o lance' : 'Lance mostrado'

  return (
    <div className="mt-4 flex flex-col gap-2">
      <Button
        variant="secondary"
        onClick={requestHint}
        disabled={hintLevel === 2 || status === 'thinking'}
        className="w-full"
      >
        <Lightbulb className="w-4 h-4 text-warning" aria-hidden />
        {label}
      </Button>
      <p className="text-[12px] text-ink-500 text-center leading-relaxed">
        {reviewable ? 'Erros e dicas reduzem o XP e trazem a linha de volta mais cedo.' : 'Erros e dicas reduzem o XP.'}
      </p>
    </div>
  )
}

function RunCounters() {
  const mistakes = useGameStore((s) => s.mistakes)
  const hints = useGameStore((s) => s.pieceHints + s.revealedMoves)
  if (mistakes === 0 && hints === 0) return null

  return (
    <div className="flex items-center gap-3 text-[12px] font-semibold text-ink-500">
      {mistakes > 0 && (
        <span className="inline-flex items-center gap-1" title="Erros">
          <XCircle className="w-3.5 h-3.5 text-danger" aria-hidden />
          {mistakes}
          <span className="sr-only">{mistakes === 1 ? 'erro' : 'erros'}</span>
        </span>
      )}
      {hints > 0 && (
        <span className="inline-flex items-center gap-1" title="Dicas">
          <Lightbulb className="w-3.5 h-3.5 text-warning" aria-hidden />
          {hints}
          <span className="sr-only">{hints === 1 ? 'dica' : 'dicas'}</span>
        </span>
      )}
    </div>
  )
}

function resultTitle(completion: ExerciseCompletion | null, reviewable: boolean): string {
  const done = reviewable ? 'Linha concluída' : 'Lição concluída'
  if (!completion) return done
  if (completion.quality === 5) return 'Perfeito!'
  if (completion.quality === 4) return 'Muito bem!'
  if (completion.quality === 3) return done
  return reviewable ? 'Vamos reforçar essa linha' : 'Quase lá! Que tal refazer?'
}

function PracticeResult({
  comment,
  tracksProgress,
  reviewable,
  nextLessonUrl,
  nextLabel,
  onRestart,
  onRewatch,
}: {
  comment: string
  tracksProgress: boolean
  reviewable: boolean
  nextLessonUrl: string
  nextLabel: string
  onRestart: () => void
  onRewatch?: () => void
}) {
  const completion = useGameStore((s) => s.completion)
  const mistakes = useGameStore((s) => s.mistakes)
  const hints = useGameStore((s) => s.pieceHints + s.revealedMoves)
  const passed = !completion || completion.quality >= 3
  const notation = useNotationStyle()

  return (
    <Card
      className={cn(
        'rise-in flex flex-col h-full p-5 sm:p-7 border-t-4',
        passed ? 'border-t-success' : 'border-t-warning',
      )}
    >
      <div className="flex items-center gap-4">
        <div
          className={cn(
            'w-14 h-14 shrink-0 rounded-full flex items-center justify-center',
            passed ? 'bg-success-soft text-success-strong' : 'bg-warning-soft text-reward-strong',
          )}
        >
          {passed ? <Trophy className="w-7 h-7" aria-hidden /> : <RefreshCcw className="w-6 h-6" aria-hidden />}
        </div>
        <div className="min-w-0">
          <h2 className="font-display font-extrabold text-[22px] sm:text-[24px] tracking-tight text-ink-900 leading-tight">
            {resultTitle(completion, reviewable)}
          </h2>
          <p className="text-[13px] font-medium text-ink-500 mt-0.5">
            {mistakes === 0 && hints === 0 ? 'Sem erros e sem dicas' : `${plural(mistakes, 'erro', 'erros')} · ${plural(hints, 'dica', 'dicas')}`}
          </p>
        </div>
      </div>

      {tracksProgress && (
        completion ? (
          <dl className={cn('mt-5 grid gap-2', completion.nextReview ? 'grid-cols-2' : 'grid-cols-1')}>
            <div className="rounded-[10px] bg-reward-subtle border border-reward/25 px-4 py-3">
              <dt className="text-[12px] font-semibold text-warning-strong">Ganhou</dt>
              <dd className="flex items-center gap-1.5 font-display font-extrabold text-[22px] text-reward-strong tabular-nums">
                <Star className="w-4 h-4 fill-current" aria-hidden />+{completion.xpEarned} XP
              </dd>
            </div>
            {/* A tutorial has no next review. */}
            {completion.nextReview && (
              <div className="rounded-[10px] bg-surface-raised border border-border-default px-4 py-3">
                <dt className="text-[12px] font-semibold text-ink-500">Volta para revisão</dt>
                <dd className="font-display font-bold text-[18px] text-ink-900 mt-0.5">{formatNextReview(completion.nextReview)}</dd>
              </div>
            )}
          </dl>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-2" aria-live="polite" aria-busy>
            <span className="sr-only">Calculando seu XP…</span>
            <div className="h-[70px] rounded-[10px] bg-surface-sunken animate-pulse" />
            <div className="h-[70px] rounded-[10px] bg-surface-sunken animate-pulse" />
          </div>
        )
      )}

      {/* The last move's explanation matters (on a card it is the answer); the generic line does not. */}
      {comment && comment !== gameCopy.lessonCompleted && (
        <p className="mt-5 text-ink-700 text-[15px] leading-relaxed">
          <GlossaryText text={formatMoves(comment, notation)} />
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2">
        <Link href={nextLessonUrl} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
          {nextLabel}
          <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
        <div className={cn('grid gap-2', onRewatch ? 'grid-cols-2' : 'grid-cols-1')}>
          <Button variant="secondary" onClick={onRestart}>
            <RefreshCcw className="w-4 h-4" aria-hidden />
            Refazer
          </Button>
          {onRewatch && (
            <Button variant="secondary" onClick={onRewatch}>
              <Eye className="w-4 h-4" aria-hidden />
              Rever a linha
            </Button>
          )}
        </div>
      </div>

      {tracksProgress && <PlayFromHere className="mt-4 self-center" />}
    </Card>
  )
}
