import type { Metadata } from 'next'
import { PLATFORM_NAMES } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { apiClient } from '@/lib/api-client'
import { saleState } from '@/lib/sale-state'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { format, formatDate, type DateOptions } from '@/i18n/format'
import { ProductLinks, SendCode } from './SaleActions'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.sales.title }
}

const DATE: DateOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }
const cardClass = 'rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm'
const headingClass = 'font-display font-semibold text-sub text-ink-900'

// The sales the platforms told us about. The admin layout lets only admins in; the API checks the
// role again.
export default async function SalesPage() {
  const [session, { t, locale }] = await Promise.all([getSession(), getI18n()])
  const text = t.sales
  const token = session?.apiToken ?? ''
  const [{ sales, products, platforms }, allCourses] = await Promise.all([apiClient.admin.sales(token), apiClient.admin.courses(token)])
  const courses = allCourses.filter((course) => !course.isTutorial).map(({ course, name }) => ({ course, name }))
  const nameOf = (course: string) => courses.find((c) => c.course === course)?.name ?? course

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{text.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-3xl space-y-8">
        <p className="text-body text-ink-700 leading-relaxed">{text.intro}</p>

        <section className={cardClass}>
          <h2 className={headingClass}>{text.ordersTitle}</h2>
          {sales.length === 0 ? (
            <p className="mt-2 text-body text-ink-600">{text.empty}</p>
          ) : (
            <ul className="mt-3 divide-y divide-border-subtle">
              {sales.map((sale) => {
                const state = saleState(sale)
                const { code } = sale
                return (
                  <li key={`${sale.platform}-${sale.orderId}-${sale.productId}`} className="py-4 last:pb-0">
                    <h3 className="text-body font-semibold text-ink-900 [overflow-wrap:anywhere]">
                      {sale.course ? nameOf(sale.course) : format(text.unlinked, { product: sale.productId })}
                    </h3>
                    <p className="text-caption text-ink-600 [overflow-wrap:anywhere]">
                      {format(text.order, { platform: PLATFORM_NAMES[sale.platform], order: sale.orderId, date: formatDate(locale, sale.createdAt, DATE) })}
                    </p>
                    <p className="mt-1 text-body text-ink-800">
                      {format(text.states[state], { date: sale.emailedAt ? formatDate(locale, sale.emailedAt, DATE) : '' })}
                    </p>
                    {code && state !== 'reversed' && state !== 'opened' && <SendCode sale={{ ...sale, code }} />}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className={cardClass}>
          <h2 className={headingClass}>{text.productsTitle}</h2>
          <p className="mt-1 text-caption text-ink-600">{text.productsIntro}</p>
          <ProductLinks products={products} courses={courses} />
        </section>

        <section className={cardClass}>
          <h2 className={headingClass}>{text.platformsTitle}</h2>
          <p className="mt-1 text-caption text-ink-600">{text.platformsIntro}</p>
          <dl className="mt-4 space-y-4">
            {platforms.map(({ platform, ready, noticeUrl }) => (
              <div key={platform}>
                <dt className="text-body font-semibold text-ink-900">{PLATFORM_NAMES[platform]}</dt>
                {noticeUrl ? (
                  <dd className="select-all text-body text-ink-800 [overflow-wrap:anywhere]">{noticeUrl}</dd>
                ) : (
                  <dd className="text-body text-danger">{text.noAddress}</dd>
                )}
                <dd className={`text-caption ${ready ? 'text-success-strong' : 'text-ink-600'}`}>{ready ? text.ready : text.notReady}</dd>
              </div>
            ))}
          </dl>
        </section>
      </PageBody>
    </div>
  )
}
