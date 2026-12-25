import type { Metadata } from 'next'
import { PLATFORM_NAMES } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { apiClient } from '@/lib/api-client'
import { saleState } from '@/lib/sale-state'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { format, formatDate, formatNumber, plural, type DateOptions } from '@/i18n/format'
import { HouseSales } from './HouseSales'
import { ProductLinks, SendCode } from './SaleActions'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.sales.title }
}

const DATE: DateOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }
const MONTH: DateOptions = { month: 'long', year: 'numeric', timeZone: 'UTC' }
const cardClass = 'rounded-[14px] border border-border-default bg-surface-card p-5 sm:p-6 shadow-sm'
const headingClass = 'font-display font-semibold text-sub text-ink-900'

// The sales the platforms told us about. The admin layout lets only admins in; the API checks the
// role again.
export default async function SalesPage() {
  const [session, { t, locale }] = await Promise.all([getSession(), getI18n()])
  const text = t.sales
  const token = session?.apiToken ?? ''
  const [{ waiting, month, sales, products, platforms }, allCourses, checkout] = await Promise.all([
    apiClient.admin.sales(token),
    apiClient.admin.courses(token),
    apiClient.admin.checkout(token),
  ])
  const courses = allCourses.filter((course) => !course.isTutorial).map(({ course, name }) => ({ course, name }))
  const nameOf = (course: string) => courses.find((c) => c.course === course)?.name ?? course

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.common.nav.admin}>{text.title}</PageTitle>
      </PageHeader>

      <PageBody className="mx-auto w-full max-w-3xl space-y-8">
        <p className="text-body text-ink-700 leading-relaxed">{text.intro}</p>

        {waiting > 0 && (
          <p className="text-body font-semibold">
            <a href="#produtos" className="text-danger underline underline-offset-4">
              {plural(locale, waiting, text.waiting)}
            </a>
          </p>
        )}

        <section className={cardClass}>
          <h2 className={headingClass}>{formatDate(locale, `${month.month}-01T12:00:00Z`, MONTH)}</h2>
          <dl className="mt-2 divide-y divide-border-subtle">
            {([
              [t.courses.report.sales, month.sales],
              [t.sales.undone, month.refunds],
              [t.courses.report.kept, month.kept],
            ] as const).map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 py-2 text-body last:pb-0">
                <dt className="text-ink-700">{label}</dt>
                <dd className="font-display oldstyle-nums font-semibold text-ink-900">{formatNumber(locale, value)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <HouseSales checkout={checkout} nameOf={nameOf} t={t} locale={locale} cardClass={cardClass} headingClass={headingClass} />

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
                    {code && sale.status !== 'REVERSED' && state !== 'opened' && <SendCode sale={{ ...sale, code }} />}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section id="produtos" className={`${cardClass} scroll-mt-24`}>
          <h2 className={headingClass}>{text.productsTitle}</h2>
          <p className="mt-1 text-caption text-ink-600">{text.productsIntro}</p>
          <ProductLinks products={products} courses={courses} />
        </section>

        <section className={cardClass}>
          <h2 className={headingClass}>{text.platformsTitle}</h2>
          <p className="mt-1 text-caption text-ink-600">{text.platformsIntro}</p>
          <dl className="mt-4 space-y-4">
            {[
              ...platforms.map((address) => ({ ...address, name: PLATFORM_NAMES[address.platform] })),
              // Without a key the house sells nothing itself, so there is no address to give away.
              ...(checkout.mode === 'OFF' ? [] : [{ platform: 'STRIPE', name: t.checkoutAdmin.stripe, ready: checkout.noticesReady, noticeUrl: checkout.noticeUrl }]),
            ].map(({ platform, name, ready, noticeUrl }) => (
              <div key={platform}>
                <dt className="text-body font-semibold text-ink-900">{name}</dt>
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
