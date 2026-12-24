import { NotebookSheet } from '@/components/notebook/Notebook'
import { getI18n } from '@/i18n/server'

// The page's own sheet, still blank: the sentence, the board and the button take their places on it.
export default async function TrainingLoading() {
  const { t } = await getI18n()
  return (
    <div role="status" className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <span className="sr-only">{t.errors.loading.label}</span>
      <NotebookSheet className="mx-auto min-h-[60dvh] max-w-[1180px] max-sm:pt-4 lg:min-h-[calc(100dvh-4rem)]">
        <div aria-hidden className="grid animate-pulse gap-x-12 motion-reduce:animate-none lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <div className="mt-2 h-5 w-40 rounded bg-paper-edge" />
            <div className="mt-4 h-9 w-full max-w-[420px] rounded bg-paper-edge" />
            <div className="mt-4 h-5 w-full max-w-[380px] rounded bg-paper-edge" />
            <div className="mt-6 h-12 w-full rounded bg-paper-edge sm:w-[260px]" />
          </div>
          <div className="mt-3 aspect-square w-[clamp(170px,100dvh-520px,100%)] rounded bg-paper-edge max-sm:mx-auto sm:w-[clamp(280px,100dvh-300px,520px)] lg:mt-2 lg:w-[min(100dvh-17rem,40cqw,620px)]" />
        </div>
      </NotebookSheet>
    </div>
  )
}
