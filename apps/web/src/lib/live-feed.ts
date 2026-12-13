interface LiveFeedEnv {
  LIVE_WS_URL?: string
  API_URL?: string
  NODE_ENV?: string
}

const DEV_LIVE_URL = 'ws://localhost:3001/live'

// Address of the API's live socket (LiveGateway, path /live), resolved on the server at
// request time and handed to the browser. By default it sits on the same host as API_URL:
// https becomes wss, and the /api prefix is dropped because the gateway is not under it.
// LIVE_WS_URL overrides that when API_URL points to a private network hostname, which the
// server can reach but the browser cannot. Null means the page has no address to offer.
export function liveFeedUrl(env: LiveFeedEnv): string | null {
  if (env.LIVE_WS_URL) return env.LIVE_WS_URL
  if (!env.API_URL) return env.NODE_ENV === 'production' ? null : DEV_LIVE_URL

  let api: URL
  try {
    api = new URL(env.API_URL)
  } catch {
    return null
  }
  if (env.NODE_ENV === 'production' && api.hostname.endsWith('.internal')) return null

  const protocol = api.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${api.host}/live`
}
