import type { VisitSource } from '@chess-openings/domain'

// Words found in the host of the page before ("m.youtube.com", "android-app://com.whatsapp") or in
// a link's utm_source.
const WORDS: [VisitSource, readonly string[]][] = [
  ['youtube', ['youtube', 'youtu']],
  ['whatsapp', ['whatsapp', 'wa']],
  ['instagram', ['instagram']],
  ['chess', ['lichess', 'chess']],
  ['email', ['email', 'mail', 'newsletter', 'lembrete']],
  ['search', ['google', 'bing', 'duckduckgo', 'yahoo', 'ecosia', 'brave']],
  ['social', ['facebook', 'fb', 'twitter', 'x', 't', 'tiktok', 'reddit', 'discord', 'telegram', 'threads', 'linkedin', 'twitch', 'kick']],
]

const known = (words: readonly string[]) => WORDS.find(([, names]) => words.some((word) => names.includes(word)))?.[0]
const sourceOf = (words: readonly string[]): VisitSource => known(words) ?? 'other'
const split = (campaign: string) => campaign.toLowerCase().split(/[^a-z]+/)

function hostOf(address: string): string | null {
  try {
    return new URL(address).hostname.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Where a visit came from, as one word: the link's own utm_source or its short form (`?de=youtube`,
 * for the description of a video), else the site of the page before.
 */
export function visitSource({ referrer, search, host }: { referrer: string; search: string; host: string }): VisitSource {
  const params = new URLSearchParams(search)
  const campaign = params.get('utm_source')
  if (campaign) return sourceOf(split(campaign))
  // Inside the app `de` also says which screen to go back to: only a place of the list counts.
  const short = known(split(params.get('de') ?? ''))
  if (short) return short
  const before = hostOf(referrer)
  if (!before || before === host.toLowerCase()) return 'direct'
  return sourceOf(before.split('.'))
}

let landing: VisitSource | null = null

// The same word for the whole visit: it is read on the first page, because the address loses the
// link's own words as the visitor moves around.
export function landingSource(): VisitSource {
  const { search, host } = window.location
  return (landing ??= visitSource({ referrer: document.referrer, search, host }))
}
