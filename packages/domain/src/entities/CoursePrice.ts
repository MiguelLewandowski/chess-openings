// What the house charges for a course on its own checkout. Real money in Brazil (BRL) would be one
// more currency here.
export type Currency = 'USD'

export interface CoursePrice {
  course: string
  currency: Currency
  // In the currency's smallest unit (cents).
  amount: number
  // Both or none: the lower price of the presale and its last day (YYYY-MM-DD).
  presaleAmount: number | null
  presaleEndsOn: string | null
  // The day the course is promised for. Set while it is still being made, empty once it is ready.
  arrivesOn: string | null
  // The presale was given up and its purchases are being returned: nothing else is sold.
  calledOffAt: Date | null
}

// Whether saving `next` ends a presale with the course made, so that whoever bought in it has what was
// promised. Clearing the day says so; a day set on a course that had none opens another presale, and
// nobody from before is part of it. Moving the day, or starting over after calling off, is neither; nor
// is a first price: without one, nothing says that the course was made.
export function deliversPresale(current: CoursePrice | null, next: CoursePrice): boolean {
  return !next.arrivesOn || (current !== null && !current.arrivesOn && !current.calledOffAt)
}

// What a buyer is asked for today.
export interface PriceNow {
  currency: Currency
  amount: number
  // Only during the presale: what it will cost after `presaleEndsOn`.
  laterAmount: number | null
  presaleEndsOn: string | null
  arrivesOn: string | null
}

const HOUR_MS = 60 * 60 * 1000

// A promised day ends when it has ended everywhere on Earth (UTC-12): a buyer in Honolulu who reads
// "until the 31st" still has the whole 31st.
export const dayIsOver = (day: string, now: Date): boolean => now.getTime() >= Date.parse(`${day}T00:00:00Z`) + 36 * HOUR_MS

// null: the course is not sold today. A presale past its promised day stops by itself: taking money
// for a course already late would be a promise broken twice.
export function priceNow(price: CoursePrice | null, now: Date): PriceNow | null {
  if (!price || price.calledOffAt || (price.arrivesOn && dayIsOver(price.arrivesOn, now))) return null
  const { currency, amount, presaleAmount, presaleEndsOn, arrivesOn } = price
  if (presaleAmount !== null && presaleEndsOn && !dayIsOver(presaleEndsOn, now)) {
    return { currency, amount: presaleAmount, laterAmount: amount, presaleEndsOn, arrivesOn }
  }
  return { currency, amount, laterAmount: null, presaleEndsOn: null, arrivesOn }
}

// Where the house does not sell for now. The hosting can say another list (see getClosedCountries).
export const CLOSED_COUNTRIES: readonly string[] = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'GB',
]

// CLOSED: the house does not sell there. CARD: a Stripe account in Brazil "can only charge Brazilian
// cards in BRL" (docs.stripe.com/currencies), so the card would be refused.
export type CountryProblem = 'CLOSED' | 'CARD'

export function countryProblem(country: string, currency: Currency, closed: readonly string[]): CountryProblem | null {
  if (closed.includes(country)) return 'CLOSED'
  return country === 'BR' && currency === 'USD' ? 'CARD' : null
}

// What the administrator fills in. A course that is ready has no `arrivesOn`, and then no presale.
export type CoursePriceInput = Pick<CoursePrice, 'amount' | 'presaleAmount' | 'presaleEndsOn' | 'arrivesOn'>

// AMOUNT: out of reach, almost always cents typed as dollars or the other way round.
export type PriceProblem = 'AMOUNT' | 'PRESALE_INCOMPLETE' | 'PRESALE_NOT_LOWER' | 'PRESALE_AFTER_ARRIVAL' | 'ARRIVAL_PAST'

const LOWEST = 100
const HIGHEST = 100_000
const isAmount = (cents: number) => Number.isInteger(cents) && cents >= LOWEST && cents <= HIGHEST

export function priceProblem({ amount, presaleAmount, presaleEndsOn, arrivesOn }: CoursePriceInput, now: Date): PriceProblem | null {
  if (!isAmount(amount) || (presaleAmount !== null && !isAmount(presaleAmount))) return 'AMOUNT'
  if (arrivesOn && dayIsOver(arrivesOn, now)) return 'ARRIVAL_PAST'
  if (presaleAmount === null && presaleEndsOn === null) return null
  // Without the day the course arrives, the page could not say what the lower price is for.
  if (presaleAmount === null || !presaleEndsOn || !arrivesOn) return 'PRESALE_INCOMPLETE'
  if (presaleAmount >= amount) return 'PRESALE_NOT_LOWER'
  return presaleEndsOn > arrivesOn ? 'PRESALE_AFTER_ARRIVAL' : null
}
