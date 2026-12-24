// How an address is stored and looked up: one spelling per person. Mail providers treat the case
// as the same mailbox, and a phone keyboard capitalises the first letter on its own.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}
