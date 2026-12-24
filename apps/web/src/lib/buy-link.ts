// Where the student was when they went to buy: the course page, a locked lesson or the end of the
// last free one.
export type BuyPlace = 'curso' | 'licao' | 'fim'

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

// "www.exemplo.com/professor" for the link's text: the address, without what nobody reads.
export function linkLabel(address: string): string {
  const { hostname, pathname } = new URL(address)
  return hostname.replace(/^www\./, '') + pathname.replace(/\/$/, '')
}
