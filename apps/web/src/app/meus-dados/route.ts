import { NextResponse } from 'next/server'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { reportError } from '@/lib/report-error'
import { getI18n } from '@/i18n/server'

// "Download my data", from the profile: a file, not a page.
export async function GET() {
  const session = await getSession()
  // A relative Location: behind the platform's proxy, the request's URL carries the internal host.
  if (!session) return new NextResponse(null, { status: 307, headers: { Location: loginPathFor('/ajustes') } })

  const { t } = await getI18n()
  let data: unknown
  try {
    data = await apiClient.account.data(session.apiToken)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error')) {
      const tooMany = error.message.startsWith('API error 429')
      if (!tooMany) reportError('meus-dados', error)
      return new NextResponse(tooMany ? t.settings.data.tooMany : t.settings.data.downloadFailed, {
        status: tooMany ? 429 : 502,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
    // A dead session leaves through redirect(), which works by throwing.
    throw error
  }
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="casa-philidor-meus-dados.json"',
      'Cache-Control': 'no-store',
    },
  })
}
