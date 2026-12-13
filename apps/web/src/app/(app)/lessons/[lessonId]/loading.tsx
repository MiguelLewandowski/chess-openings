import { getI18n } from '@/i18n/server'

// The lesson's own shape while it loads: the board and the coach in their final places, so the
// screen does not jump from a centered spinner to a two-column layout.
export default async function LessonLoading() {
  const { t } = await getI18n()
  return (
    <div className="flex-1" role="status" aria-label={t.lesson.loading}>
      <div className="min-h-14 sm:min-h-16 border-b border-border-subtle bg-surface-card/90 px-4 sm:px-6 lg:px-8 2xl:px-10 flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-surface-sunken" />
        <div className="space-y-1.5">
          <div className="h-4 w-44 rounded bg-surface-sunken animate-pulse" />
          <div className="h-3 w-28 rounded bg-surface-sunken animate-pulse" />
        </div>
      </div>
      <div className="@container px-4 sm:px-6 lg:px-8 2xl:px-10 py-3 sm:py-6">
        <div className="grid grid-cols-1 gap-4 sm:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(340px,420px)] @7xl:grid-cols-[minmax(0,1fr)_480px] @4xl:gap-8">
          <div className="flex justify-center">
            <div className="w-full max-w-[calc(100dvh-12rem)] lg:max-w-[calc(100dvh-9rem)] aspect-square rounded-[12px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)">
              <div className="h-full w-full rounded-[7px] animate-pulse [background:repeating-conic-gradient(var(--board-dark)_0_25%,var(--board-light)_0_50%)_0_0/25%_25%] opacity-60" />
            </div>
          </div>
          <div className="rounded-[12px] border border-border-subtle bg-surface-card shadow-sm p-5 space-y-4">
            <div className="h-5 w-40 rounded bg-surface-sunken animate-pulse" />
            <div className="h-1.5 w-full rounded-full bg-surface-sunken" />
            <div className="h-24 w-full rounded-[10px] bg-surface-sunken animate-pulse" />
            <div className="h-11 w-full rounded-[8px] bg-surface-sunken animate-pulse" />
          </div>
        </div>
      </div>
      <span className="sr-only">{t.lesson.loadingShort}</span>
    </div>
  )
}
