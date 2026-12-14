import { logout } from '@/lib/session'

// Where the API client sends a request whose session the API refused (password reset on
// another device, account gone). Pages cannot change cookies while rendering; a route can.
export async function GET() {
  await logout()
  // A relative Location: behind the platform's proxy, request.url carries the internal host.
  return new Response(null, { status: 307, headers: { Location: '/login' } })
}
