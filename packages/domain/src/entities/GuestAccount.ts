// A guest is an ordinary student account created on the spot, so progress, streak and XP
// work unchanged. What marks it as a guest is its e-mail: `.invalid` is reserved by RFC 2606
// and never resolves, so the address can't collide with a real one or receive mail. Keeping
// the mark in the e-mail avoids a schema column for something only the UI cares about.
export const GUEST_NAME = 'Visitante'
export const GUEST_EMAIL_DOMAIN = 'visitante.invalid'

export function guestEmail(uniqueId: string): string {
  return `visitante-${uniqueId}@${GUEST_EMAIL_DOMAIN}`
}

export function isGuestEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${GUEST_EMAIL_DOMAIN}`)
}
