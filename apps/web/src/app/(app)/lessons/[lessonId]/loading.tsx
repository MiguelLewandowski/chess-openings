import '@/components/chess/lesson.css'
import { getI18n } from '@/i18n/server'

// The lesson's own shape while it loads: the board without pieces and the page beside it, in their
// final places, so nothing jumps when the lesson arrives.
export default async function LessonLoading() {
  const { t } = await getI18n()
  return (
    <div className="ls" role="status" aria-label={t.lesson.loading}>
      <div className="ls-book">
        <div className="ls-board">
          <div className="ls-frame rounded-[10px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)">
            <div className="h-full w-full rounded-[7px] [background:repeating-conic-gradient(var(--board-dark)_0_25%,var(--board-light)_0_50%)_0_0/25%_25%]" />
          </div>
        </div>
        <div className="ls-ribbon" aria-hidden />
        <div className="ls-sheet">
          <div className="ls-head" />
          <div className="ls-body" />
        </div>
      </div>
      <span className="sr-only">{t.lesson.loadingShort}</span>
    </div>
  )
}
