import { apiClient } from '@/lib/api-client'
import { resetTokenFrom } from '@/lib/account'
import { reportError } from '@/lib/report-error'

// RFC 8058 one-click unsubscribe: the mail client (Gmail's own "Unsubscribe" button) POSTs here,
// with no cookie, the address from the List-Unsubscribe header. It must not redirect.
export async function POST(request: Request) {
  const token = resetTokenFrom(new URL(request.url).searchParams.get('token') ?? undefined)
  if (!token) return new Response('Invalid link.', { status: 400 })
  try {
    await apiClient.reminders.unsubscribe(token)
    return new Response('Unsubscribed.', { status: 200 })
  } catch (error) {
    const invalid = error instanceof Error && error.message.startsWith('API error 400')
    if (!invalid) reportError('unsubscribe', error)
    return new Response(invalid ? 'Invalid link.' : 'Try again later.', { status: invalid ? 400 : 502 })
  }
}
