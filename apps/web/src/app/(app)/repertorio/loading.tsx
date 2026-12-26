import { NotebookSheet } from '@/components/notebook/Notebook'
import { getI18n } from '@/i18n/server'

// The page's own sheet, still blank: the sentence, the board and the answers take their places on it.
export default async function RepertoireLoading() {
  const { t } = await getI18n()
  return (
    <div role="status" className="flex flex-1 flex-col p-2 lg:px-5 lg:py-4">
      <span className="sr-only">{t.errors.loading.label}</span>
      <NotebookSheet ruled={false} className="mx-auto w-full max-w-[1240px] flex-1 px-3.5 pt-3.5 pb-3 lg:px-8 lg:py-4.5">
        <div aria-hidden className="animate-pulse motion-reduce:animate-none">
          <div className="h-[58px] max-w-[640px] rounded bg-paper-edge lg:h-[74px]" />
          <div className="mt-3.5 grid gap-3 lg:grid-cols-[minmax(0,min(49%,calc(100dvh-182px)))_minmax(0,1fr)] lg:gap-[30px]">
            <div className="aspect-square w-[min(100%,calc(100dvh-624px),340px)] min-w-[168px] justify-self-center rounded bg-paper-edge lg:w-full" />
            <div className="space-y-3">
              <div className="aspect-[20/5] rounded bg-paper-edge" />
              <div className="h-36 rounded bg-paper-edge" />
              <div className="h-12 rounded bg-paper-edge lg:w-60" />
            </div>
          </div>
        </div>
      </NotebookSheet>
    </div>
  )
}
