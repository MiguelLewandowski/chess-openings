// Read at request time, on the server only (Server Components, Server Actions and
// the proxy). A runtime variable, unlike NEXT_PUBLIC_*, is not baked into the build: the same
// image works against any API address, including a private network hostname. In production
// a missing value throws instead of silently calling localhost.
export function apiBase(): string {
  const url = process.env.API_URL
  if (url) return url

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Missing required environment variable API_URL (e.g. https://api.example.com/api).')
  }
  return 'http://localhost:3001/api'
}
