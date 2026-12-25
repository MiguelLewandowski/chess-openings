import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'

// The answer comes in two parts, seconds apart: a Server Action would only deliver both at the end.
// The browser never sees the API's address nor the token, so the question passes through here.
const BODY_LIMIT = 8_000

export async function POST(request: Request): Promise<Response> {
  const session = await getSession()
  if (!session) return new Response(null, { status: 401 })
  // Only the site itself asks: another page cannot spend the student's questions.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 })
  const body = await request.text()
  if (body.length > BODY_LIMIT) return new Response(null, { status: 413 })
  return apiClient.assistant.ask(body, session.apiToken, request.signal)
}
