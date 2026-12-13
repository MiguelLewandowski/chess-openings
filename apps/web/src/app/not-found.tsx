import Link from 'next/link'
import { EmptyState, buttonClasses } from '@/components/ui'
import { getI18n } from '@/i18n/server'

export default async function NotFound() {
  const { t } = await getI18n()
  return (
    <div className="flex-1 min-h-[60vh] flex items-center justify-center px-4">
      <EmptyState
        title={t.errors.notFound.title}
        description={t.errors.notFound.description}
        action={
          <Link href="/profile" className={buttonClasses()}>
            {t.errors.notFound.toProfile}
          </Link>
        }
      />
    </div>
  )
}
