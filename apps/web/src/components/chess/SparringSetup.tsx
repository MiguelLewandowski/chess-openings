'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import { ArrowLeft } from 'lucide-react'
import type { SparringCourse } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { pickColor, type ColorChoice } from '@/lib/game-panel'
import { playHref, type PlayBackLink, type SparringColor } from '@/lib/sparring'
import { BOT_LEVELS, botLevel, type BotLevelKey } from '@/lib/sparring-bot'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { BoardColumn, GameBoardFrame, PlayScreen, PlayerBar } from './GameScreen'

const NO_MATERIAL = { captured: [], advantage: 0 }

// The opponent picker, the page's first screen (like Chess.com's "Play vs Computer"): the board
// on the left, and on the right a compact grid of the seven bots (name and rating), the side to
// play, where to start from, and one "Play" button.
export function SparringLobby({
  courses,
  initialLevel,
  initialColor,
  back,
  guest,
  userName,
}: {
  courses: SparringCourse[]
  initialLevel: BotLevelKey
  initialColor: SparringColor
  back: PlayBackLink
  guest: boolean
  userName: string
}) {
  const { t } = useI18n()
  const m = t.chess.sparring
  const backLabel = back.target === 'lesson' ? m.backToLesson : back.target === 'course' ? m.backToCourse : back.target === 'trail' ? t.trail.backToTrail : m.backToOpenings
  const g = m.game
  const router = useRouter()
  const ids = useId()
  const [levelKey, setLevelKey] = useState<BotLevelKey>(initialLevel)
  const [color, setColor] = useState<ColorChoice>(initialColor)
  // "initial", or "<openingSlug>/<lessonId>" for the end of a finished lesson.
  const [start, setStart] = useState('initial')
  const lessonStart = courses.flatMap((c) => c.starts.map((st) => ({ value: `${c.openingSlug}/${st.lessonId}`, st }))).find((s) => s.value === start)?.st
  const level = botLevel(levelKey)
  // The preview board turns with the side chosen; "random" shows White's side.
  const shownColor: SparringColor = lessonStart ? lessonStart.color : color === 'black' ? 'black' : 'white'
  const shownFen = lessonStart?.fen ?? ChessWrapper.STARTING_FEN

  const boardRef = useRef<HTMLDivElement>(null)
  const cgRef = useRef<Api | null>(null)
  useEffect(() => {
    if (!boardRef.current) return
    cgRef.current = Chessground(boardRef.current, { fen: ChessWrapper.STARTING_FEN, viewOnly: true })
    return () => {
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [])
  useEffect(() => {
    cgRef.current?.set({ fen: shownFen, orientation: shownColor })
  }, [shownFen, shownColor])

  const play = () => {
    const from = back.target === 'openings' ? undefined : back.href
    if (lessonStart) router.push(playHref({ fen: lessonStart.fen, color: lessonStart.color, level: levelKey, lesson: lessonStart.lessonTitle, lessonId: lessonStart.lessonId, from }))
    else router.push(playHref({ color: pickColor(color, Math.random), level: levelKey, from }))
  }

  const pressed = 'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-act'

  return (
    <PlayScreen
      guest={guest}
      boardOnPhone={false}
      board={
        <BoardColumn
          top={<PlayerBar name={level.name} rating={level.rating} bot color={shownColor === 'white' ? 'black' : 'white'} material={NO_MATERIAL} status={null} />}
          bottom={<PlayerBar name={userName} bot={false} color={shownColor} material={NO_MATERIAL} status={null} />}
        >
          <GameBoardFrame>
            <div ref={boardRef} className="h-full w-full" />
          </GameBoardFrame>
        </BoardColumn>
      }
      panel={
        <section aria-labelledby={`${ids}-title`} className="flex h-full flex-col rounded-[10px] bg-surface-card ring-1 ring-border-subtle overflow-hidden">
          <header className="flex items-center gap-1 border-b border-border-subtle px-2 py-1.5">
            <Link
              href={back.href}
              aria-label={backLabel}
              title={backLabel}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] text-ink-600 hover:bg-surface-sunken hover:text-ink-900"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </Link>
            <h1 id={`${ids}-title`} className="font-display text-[22px] font-semibold text-ink-900">
              {g.lobbyTitle}
            </h1>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
            <fieldset>
              <legend className="sr-only">{m.strength}</legend>
              <div className="grid grid-cols-2 gap-1.5">
                {BOT_LEVELS.map((bot) => {
                  const selected = bot.key === levelKey
                  return (
                    <label
                      key={bot.key}
                      className={cn(
                        'flex items-center gap-2.5 min-h-14 rounded-[8px] px-2.5 py-1.5 cursor-pointer transition-colors',
                        pressed,
                        selected ? 'bg-act text-on-act' : 'text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-subtle)] hover:bg-surface-raised',
                      )}
                    >
                      <input type="radio" name={`${ids}-bot`} value={bot.key} checked={selected} onChange={() => setLevelKey(bot.key)} className="sr-only" />
                      <span
                        aria-hidden
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] font-display text-[20px] font-semibold',
                          selected ? 'bg-white/15 text-on-act' : 'bg-(--board-frame) text-brass-light',
                        )}
                      >
                        {bot.name.slice(0, 1)}
                      </span>
                      <span className="flex flex-col leading-tight min-w-0">
                        <span className="text-[17px] font-semibold truncate">{bot.name}</span>
                        <span className={cn('text-[16px] tabular-nums', selected ? 'text-on-act' : 'text-ink-600')}>{bot.rating}</span>
                      </span>
                    </label>
                  )
                })}
                {/* Seven opponents leave the eighth place free: the note costs no height there. */}
                <p className="flex items-center px-1 text-[16px] leading-tight text-ink-600">{m.ladder}</p>
              </div>
              <p className="mt-2 text-[16px] text-ink-700" aria-live="polite">
                <span className="sr-only">{format(m.levelRating, { rating: level.rating })}. </span>
                {m.levels[level.key]}
              </p>
            </fieldset>

            {!lessonStart && (
              <fieldset>
                <legend className="mb-1.5 text-[17px] font-semibold text-ink-700">{m.start.color}</legend>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['white', 'random', 'black'] as const).map((side) => (
                    <label
                      key={side}
                      className={cn(
                        'flex h-11 items-center justify-center gap-2 rounded-[6px] text-[16px] font-semibold cursor-pointer transition-colors',
                        pressed,
                        color === side ? 'bg-act text-on-act' : 'shadow-[inset_0_0_0_1px_var(--color-border-strong)] text-ink-900 hover:bg-surface-raised',
                      )}
                    >
                      <input type="radio" name={`${ids}-color`} checked={color === side} onChange={() => setColor(side)} className="sr-only" />
                      <span
                        aria-hidden
                        className={cn(
                          'h-4 w-4 shrink-0 rounded-full ring-1 ring-ink-600',
                          side === 'white' ? 'bg-piece-white' : side === 'black' ? 'bg-piece-black' : 'bg-[linear-gradient(90deg,var(--color-piece-white)_50%,var(--color-piece-black)_50%)]',
                        )}
                      />
                      {side === 'random' ? g.random : m.start[side]}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {courses.length > 0 && (
              <label className="flex flex-col gap-1.5 text-[17px] font-semibold text-ink-700">
                {m.start.title}
                <select
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="w-full h-11 rounded-[6px] bg-surface-card px-2.5 text-[16px] font-normal text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)]"
                >
                  <option value="initial">{m.start.initial}</option>
                  {courses.map((course) => (
                    <optgroup key={course.openingSlug} label={course.openingName}>
                      {course.starts.map((st) => (
                        <option key={st.lessonId} value={`${course.openingSlug}/${st.lessonId}`}>
                          {st.order}. {st.lessonTitle}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-border-subtle p-3">
            <Button variant="primary" size="lg" onClick={play} className="w-full">
              {g.play}
            </Button>
            <p className="text-[16px] text-ink-600">
              {m.engine}{' '}
              <Link href="/licencas" className="underline underline-offset-2 hover:text-ink-900">
                {m.licenses}
              </Link>
            </p>
          </div>
        </section>
      }
    />
  )
}
