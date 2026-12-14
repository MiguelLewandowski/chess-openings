import { getI18n } from '@/i18n/server'

// The lesson's own shape while it loads: the board and the paper page in their final places, so the
// screen does not jump from a centered spinner to a two-column layout.
export default async function LessonLoading() {
  const { t } = await getI18n()
  return (
    <div className="flex-1" role="status" aria-label={t.lesson.loading}>
      <div className="@container px-4 sm:px-6 lg:px-8 2xl:px-10 py-3 sm:py-6 mx-auto w-full max-w-[1360px]">
        <div className="mb-3 sm:mb-4 h-9 w-36 rounded bg-surface-sunken animate-pulse" />
        <div className="grid grid-cols-1 gap-5 sm:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] @7xl:grid-cols-[minmax(0,1fr)_520px] @4xl:gap-10">
          <div className="flex justify-center">
            <div className="w-full max-w-[calc(100dvh-13rem)] lg:max-w-[calc(100dvh-10rem)]">
              <div className="aspect-square rounded-[12px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)">
                <div className="h-full w-full rounded-[7px] animate-pulse [background:repeating-conic-gradient(var(--board-dark)_0_25%,var(--board-light)_0_50%)_0_0/25%_25%] opacity-60" />
              </div>
              <div className="mx-auto mt-3 h-4 w-48 rounded bg-surface-sunken animate-pulse" />
            </div>
          </div>
          <div className="nb-plain px-5 pt-6 pb-6 sm:px-8 sm:pt-8 space-y-4">
            <div className="h-3 w-40 rounded bg-paper-edge animate-pulse" />
            <div className="h-7 w-56 rounded bg-paper-edge animate-pulse" />
            <div className="h-10 w-28 rounded bg-paper-edge animate-pulse mt-6" />
            <div className="h-24 w-full rounded bg-paper-edge/70 animate-pulse" />
            <div className="h-12 w-full rounded-[8px] bg-paper-edge animate-pulse" />
          </div>
        </div>
      </div>
      <span className="sr-only">{t.lesson.loadingShort}</span>
    </div>
  )
}
