'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { SparringCourse } from '@chess-openings/domain'
import { BoardSheet, BoardSheetDetail, BoardSheetTitle, TickedChoice } from '@/components/notebook'
import { Button } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { pickColor, type ColorChoice } from '@/lib/game-panel'
import { playHref, type PlayBackLink, type SparringColor } from '@/lib/sparring'
import { BOT_LEVELS, botLevel, type BotLevelKey } from '@/lib/sparring-bot'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { MiniBoard } from './MiniBoard'

const FROM_START = 'initial'
type Choosing = 'opponent' | 'lesson' | null

// The games page: one opponent, one button, and the board as the game starts. The other opponents
// and the ends of the lessons are a tap away, one at a time, in the same place.
export function SparringLobby({
  courses,
  initialLevel,
  initialColor,
  choosing,
  back,
  guest,
}: {
  courses: SparringCourse[]
  initialLevel: BotLevelKey
  initialColor: SparringColor
  // Opened to change the opponent of the game before: the list starts in sight.
  choosing: boolean
  back: PlayBackLink
  guest: boolean
}) {
  const { t } = useI18n()
  const m = t.chess.sparring
  const router = useRouter()
  const listId = useId()
  const [levelKey, setLevelKey] = useState<BotLevelKey>(initialLevel)
  const [color, setColor] = useState<ColorChoice>(initialColor)
  // Or "<openingSlug>/<lessonId>", for the end of a finished lesson.
  const [start, setStart] = useState(FROM_START)
  const [open, setOpen] = useState<Choosing>(choosing ? 'opponent' : null)
  const lessonStart = courses.flatMap((c) => c.starts.map((st) => ({ value: `${c.openingSlug}/${st.lessonId}`, st }))).find((s) => s.value === start)?.st
  // The board turns with the side chosen; the draw shows White's.
  const shownColor: SparringColor = lessonStart?.color ?? (color === 'black' ? 'black' : 'white')

  const play = () => {
    const from = back.target === 'openings' ? undefined : back.href
    if (lessonStart) router.push(playHref({ fen: lessonStart.fen, color: lessonStart.color, level: levelKey, lesson: lessonStart.lessonTitle, lessonId: lessonStart.lessonId, from }))
    else router.push(playHref({ color: pickColor(color, Math.random), level: levelKey, from }))
  }

  const disclosure = (which: Exclude<Choosing, null>, label: string) => (
    <button
      type="button"
      aria-expanded={open === which}
      aria-controls={open === which ? listId : undefined}
      onClick={() => setOpen(open === which ? null : which)}
      className="link-pen cursor-pointer text-body leading-9"
    >
      {label}
    </button>
  )

  return (
    <BoardSheet
      phoneRoom={guest ? '[--room:clamp(160px,100dvh-605px,100%)]' : '[--room:clamp(160px,100dvh-565px,100%)]'}
      head={
        <>
          {back.target !== 'openings' && (
            <p className="w-fit text-body leading-9">
              <Link href={back.href} className="link-pen">
                {back.target === 'lesson' ? m.backToLesson : back.target === 'course' ? m.backToCourse : t.trail.backToTrail}
              </Link>
            </p>
          )}
          <div aria-live="polite">
            <p className="nb-ink text-[20px] leading-9">{format(m.strength, { rating: botLevel(levelKey).rating })}</p>
            <BoardSheetTitle>{format(m.against, { opponent: m.opponents[levelKey] })}</BoardSheetTitle>
            <BoardSheetDetail className="min-h-[72px]">{m.levels[levelKey]}</BoardSheetDetail>
          </div>
        </>
      }
      board={<MiniBoard fen={lessonStart?.fen ?? ChessWrapper.STARTING_FEN} orientation={shownColor} label={lessonStart?.lessonTitle ?? m.start.initial} className="w-full" />}
      foot={
        <>
          {open && (
            <div id={listId}>
              {open === 'opponent' ? (
                <TickedChoice
                  label={m.game.changeOpponent}
                  value={levelKey}
                  onChoose={setLevelKey}
                  className="grid w-fit grid-cols-2 gap-x-10 sm:grid-cols-4"
                  options={BOT_LEVELS.map((bot) => ({ value: bot.key, label: <>{bot.name} <span className="font-normal tabular-nums text-ink-600">{bot.rating}</span></> }))}
                />
              ) : (
                <select
                  aria-label={m.start.title}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="my-[13px] h-11 w-full max-w-[420px] rounded-[6px] bg-paper px-2.5 text-[16px] text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)]"
                >
                  <option value={FROM_START}>{m.start.initial}</option>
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
              )}
            </div>
          )}
          <p className="w-fit text-body leading-9">
            <Link href="/licencas" className="text-ink-600 underline underline-offset-4 hover:text-ink-900">{m.credits}</Link>
          </p>
        </>
      }
    >
      {lessonStart ? (
        <p className="text-body leading-9 text-ink-700">{lessonStart.color === 'white' ? m.playingWhite : m.playingBlack}</p>
      ) : (
        <TickedChoice<ColorChoice>
          label={m.start.color}
          value={color}
          onChoose={setColor}
          options={(['white', 'black', 'random'] as const).map((side) => ({ value: side, label: side === 'random' ? m.game.random : m.start[side] }))}
        />
      )}
      <Button size="lg" onClick={play} className="my-3 w-full sm:my-[30px] sm:w-fit sm:min-w-[260px]">
        {m.game.play}
      </Button>
      <div className="flex flex-wrap gap-x-7">
        {disclosure('opponent', m.game.changeOpponent)}
        {courses.length > 0 && disclosure('lesson', m.start.title)}
      </div>
    </BoardSheet>
  )
}
