import { liveFeedUrl } from '@/lib/live-feed'
import { LiveFeed } from './LiveFeed'

// The socket address is resolved here, on the server and at request time (the app layout is
// dynamic), so the same image works in any environment without a NEXT_PUBLIC_* variable.
export default function LivePage() {
  return <LiveFeed url={liveFeedUrl(process.env)} />
}
