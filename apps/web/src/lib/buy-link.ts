import type { BuyPlace, VisitSource } from '@chess-openings/domain'

const ORIGIN = 'casaphilidor'

// The author's checkout, with where the visitor came from. `src` and `sck` are the names Hotmart
// reports the origin of a sale by, and Kiwify's sale has the same fields; `utm_*` is the common one.
// What the author already put in the address stays as it is.
export function buyLink(buyUrl: string, place: BuyPlace): string {
  const url = new URL(buyUrl)
  const origin = { src: ORIGIN, sck: `${ORIGIN}_${place}`, utm_source: ORIGIN, utm_content: place }
  for (const [name, value] of Object.entries(origin)) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, value)
  }
  return url.toString()
}

// The same link, with where this visit began ("casaphilidor_fim_youtube"): the author's own sales
// report then tells which ones came from the video. An origin the author wrote stays as it is.
export function withSource(link: string, source: VisitSource): string {
  if (source === 'direct') return link
  const url = new URL(link)
  const ours = url.searchParams.get('sck')
  if (ours?.startsWith(`${ORIGIN}_`)) url.searchParams.set('sck', `${ours}_${source}`)
  if (!url.searchParams.has('utm_medium')) url.searchParams.set('utm_medium', source)
  return url.toString()
}

// "www.exemplo.com/professor" for the link's text: the address, without what nobody reads.
export function linkLabel(address: string): string {
  const { hostname, pathname } = new URL(address)
  return hostname.replace(/^www\./, '') + pathname.replace(/\/$/, '')
}
