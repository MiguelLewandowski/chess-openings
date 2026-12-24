// Where anyone writes to the house: data requests, course mistakes, anything else.
export const CONTACT_EMAIL = 'contato@casaphilidor.com'

export function contactMail({ subject, body }: { subject?: string; body?: string } = {}): string {
  // encodeURIComponent, not URLSearchParams: mail apps read "+" as a plus sign, not as a space.
  const query = Object.entries({ subject, body }).flatMap(([key, value]) => (value ? [`${key}=${encodeURIComponent(value)}`] : []))
  return `mailto:${CONTACT_EMAIL}${query.length > 0 ? `?${query.join('&')}` : ''}`
}
