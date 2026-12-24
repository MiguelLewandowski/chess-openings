import { NotebookSheet } from '@/components/notebook/Notebook'
import { getI18n } from '@/i18n/server'

// The page's own sheet, still blank: the sentence, the button and the board take their places on it.
export default async function DashboardLoading() {
  const { t } = await getI18n()
  return (
    <div role="status" className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <span className="sr-only">{t.errors.loading.label}</span>
      <NotebookSheet className="mx-auto min-h-[60dvh] max-w-[1180px] pt-8 pb-9 lg:min-h-[calc(100dvh-4rem)]">
        <div aria-hidden className="animate-pulse motion-reduce:animate-none">
          <div className="mt-2 h-5 w-52 rounded bg-paper-edge" />
          <div className="mt-5 h-10 w-full max-w-[520px] rounded bg-paper-edge" />
          <div className="mt-4 h-5 w-full max-w-[420px] rounded bg-paper-edge" />
          <div className="mt-6 h-12 w-full rounded bg-paper-edge sm:w-[260px]" />
        </div>
      </NotebookSheet>
    </div>
  )
}
