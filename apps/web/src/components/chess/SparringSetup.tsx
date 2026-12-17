'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { SparringCourse } from '@chess-openings/domain'
import { Button, Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import { playHref, type SparringColor } from '@/lib/sparring'
import { BOT_LEVELS, botLevel, type BotLevelKey } from '@/lib/sparring-bot'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

// The opponent, one of seven named levels from about 400 to about 1600. Native radio buttons, so
// the arrow keys move between them and a screen reader announces the group.
export function SparringLevelPicker({ value, onChange }: { value: BotLevelKey; onChange: (key: BotLevelKey) => void }) {
  const { t } = useI18n()
  const m = t.chess.sparring
  const name = useId()
  const selected = botLevel(value)

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-[17px] font-semibold text-ink-700 mb-2">{m.strength}</legend>
      <div className="grid grid-cols-2 sm:grid-cols-4 @4xl:grid-cols-2 gap-1.5">
        {BOT_LEVELS.map((level) => (
          <label
            key={level.key}
            className={cn(
              'flex flex-col justify-center min-h-12 px-3 py-1.5 rounded-[6px] cursor-pointer transition-colors',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-act',
              value === level.key ? 'bg-act text-on-act' : 'shadow-[inset_0_0_0_1px_var(--color-border-strong)] text-ink-900 hover:bg-surface-raised',
            )}
          >
            <input type="radio" name={name} value={level.key} checked={value === level.key} onChange={() => onChange(level.key)} className="sr-only" />
            <span className="text-[17px] font-semibold leading-tight">{level.name}</span>
            <span className={cn('text-caption leading-tight', value === level.key ? 'text-on-act' : 'text-ink-600')}>{format(m.levelRating, { rating: level.rating })}</span>
          </label>
        ))}
      </div>
      <p className="text-[17px] text-ink-700" aria-live="polite">
        <span className="font-semibold text-ink-900">{selected.name}:</span> {m.levels[selected.key]}
      </p>
    </fieldset>
  )
}

// A new game from the start (either side) or from the end of a lesson the student finished.
export function SparringStartPicker({ courses, level, player }: { courses: SparringCourse[]; level: BotLevelKey; player: SparringColor }) {
  const { t } = useI18n()
  const s = t.chess.sparring.start
  const router = useRouter()
  const ids = useId()
  const [source, setSource] = useState<'initial' | 'lesson'>('initial')
  const [color, setColor] = useState<SparringColor>(player)
  const [courseSlug, setCourseSlug] = useState(courses[0]?.openingSlug ?? '')
  const course = courses.find((c) => c.openingSlug === courseSlug) ?? courses[0]
  const [lessonId, setLessonId] = useState(course?.starts[0]?.lessonId ?? '')
  const start = course?.starts.find((st) => st.lessonId === lessonId) ?? course?.starts[0]

  const go = () => {
    if (source === 'lesson' && start) router.push(playHref({ fen: start.fen, color: start.color, level, lesson: start.lessonTitle }))
    else router.push(playHref({ color, level }))
  }

  const selectClass =
    'w-full h-12 rounded-[6px] bg-surface-card px-3 text-[17px] text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)]'

  return (
    <Card className="p-5">
      <details>
        <summary className="cursor-pointer text-[17px] font-semibold text-ink-900">{s.title}</summary>
        <div className="mt-4 flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{s.title}</legend>
            {(['initial', 'lesson'] as const).map((option) => (
              <label key={option} className="flex items-center gap-3 text-[17px] text-ink-900 cursor-pointer">
                <input type="radio" name={`${ids}-source`} checked={source === option} onChange={() => setSource(option)} className="h-5 w-5 accent-(--color-act)" />
                {option === 'initial' ? s.initial : s.lesson}
              </label>
            ))}
          </fieldset>

          {source === 'initial' ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-[17px] font-semibold text-ink-700 mb-1">{s.color}</legend>
              <div className="flex gap-4">
                {(['white', 'black'] as const).map((side) => (
                  <label key={side} className="flex items-center gap-2 text-[17px] text-ink-900 cursor-pointer">
                    <input type="radio" name={`${ids}-color`} checked={color === side} onChange={() => setColor(side)} className="h-5 w-5 accent-(--color-act)" />
                    {s[side]}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : courses.length === 0 ? (
            <p className="text-[17px] text-ink-600">{s.empty}</p>
          ) : (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-[17px] font-semibold text-ink-700">
                {s.course}
                <select
                  className={selectClass}
                  value={course?.openingSlug}
                  onChange={(e) => {
                    setCourseSlug(e.target.value)
                    setLessonId(courses.find((c) => c.openingSlug === e.target.value)?.starts[0]?.lessonId ?? '')
                  }}
                >
                  {courses.map((c) => (
                    <option key={c.openingSlug} value={c.openingSlug}>
                      {c.openingName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[17px] font-semibold text-ink-700">
                {s.lessonPick}
                <select className={selectClass} value={start?.lessonId} onChange={(e) => setLessonId(e.target.value)}>
                  {course?.starts.map((st) => (
                    <option key={st.lessonId} value={st.lessonId}>
                      {st.order}. {st.lessonTitle}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <Button variant="primary" size="lg" onClick={go} disabled={source === 'lesson' && !start}>
            {s.play}
          </Button>
        </div>
      </details>
    </Card>
  )
}
