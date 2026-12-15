// A token that proves an unsubscribe link was issued by us for this account, so it works
// without logging in and cannot be forged for someone else.
export interface IUnsubscribeTokens {
  sign(userId: string): string
  /** The user id the token was signed for, or null when it is not ours. */
  verify(token: string): string | null
}
