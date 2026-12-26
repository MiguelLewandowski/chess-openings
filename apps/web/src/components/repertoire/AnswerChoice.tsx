import Link from 'next/link'
import { useId } from 'react'
import type { OfferedAnswer, RepertoireGapDetail, TaughtBy } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { answerIdea, numbered, shareText } from '@/lib/repertoire'

// The good answers to a gap, one line each: the move, what it does, how often people like the
// student play it and the lesson that teaches it.
export function AnswerChoice({ gap, chosen, onChoose, signedIn }: { gap: RepertoireGapDetail; chosen: string | null; onChoose: (san: string) => void; signedIn: boolean }) {
  const { t } = useI18n()
  const name = useId()
  return (
    <div role="radiogroup" aria-label={t.repertoire.answers.label} className="border-t border-paper-edge">
      {gap.answers.map((answer) => (
        <AnswerRow key={answer.san} {...{ gap, answer, name, signedIn }} checked={answer.san === chosen} onChoose={() => onChoose(answer.san)} />
      ))}
      {gap.volume !== 'enough' && <p className="pt-1.5 text-[16px] text-ink-600 max-lg:hidden">{t.repertoire.answers.few}</p>}
    </div>
  )
}

function AnswerRow({ gap, answer, name, checked, onChoose, signedIn }: { gap: RepertoireGapDetail; answer: OfferedAnswer; name: string; checked: boolean; onChoose: () => void; signedIn: boolean }) {
  const { t, locale } = useI18n()
  const ply = gap.line.length
  const idea = answerIdea(t.repertoire, locale, answer, ply)
  const lesson = answer.taughtBy
  const share = shareText(t.repertoire.answers, locale, gap, answer)
  return (
    <div className={cn('border-b border-paper-edge hover:bg-surface-raised', checked && 'bg-surface-raised')}>
      <label className="grid min-h-11 cursor-pointer grid-cols-[22px_auto_1fr] items-center gap-x-2.5 py-1.5 short-phone:py-0.5 short-desk:py-1 has-focus-visible:outline-2 has-focus-visible:outline-(--focus) lg:gap-x-3 lg:px-1">
        <input type="radio" name={name} value={answer.san} checked={checked} onChange={onChoose} className="sr-only" />
        <span aria-hidden className={cn('h-[18px] w-[18px] rounded-full', checked ? 'border-[6px] border-act' : 'border-2 border-ink-500')} />
        <span className="min-w-[58px] font-display text-[22px] font-semibold leading-[1.1] lg:min-w-[86px] lg:text-[24px]">{numbered(ply, answer.san, locale)}</span>
        <span className="text-[17px] leading-[1.22] lg:text-[18px] lg:leading-[1.3]">
          {idea ?? share}
          {((idea && share) || lesson) && (
            <small className="block text-[16px] text-ink-600 max-lg:hidden">
              {idea && share}
              {idea && share && lesson && ' · '}
              {lesson && (
                <LessonLink lesson={lesson} signedIn={signedIn}>
                  {format(lesson.locked ? t.repertoire.answers.lessonPaid : t.repertoire.answers.lesson, { course: lesson.courseName })}
                </LessonLink>
              )}
            </small>
          )}
        </span>
      </label>
    </div>
  )
}

// To the lesson itself for who can open it, to the course's page for everybody else.
export function LessonLink({ lesson, signedIn, children }: { lesson: TaughtBy; signedIn: boolean; children: React.ReactNode }) {
  return (
    <Link href={signedIn && !lesson.locked ? `/lessons/${lesson.lessonId}` : `/openings/${lesson.courseSlug}`} className="link-pen">
      {children}
    </Link>
  )
}
