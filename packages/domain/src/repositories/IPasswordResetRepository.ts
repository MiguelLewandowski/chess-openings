export interface ResetTokenRecord {
  id: string
  userId: string
  expiresAt: Date
  usedAt: Date | null
}

export interface PasswordResetUser {
  id: string
  email: string
  name: string | null
}

export interface IPasswordResetRepository {
  // Case-insensitive: accounts keep the e-mail as typed at sign-up.
  findUserByEmail(email: string): Promise<PasswordResetUser | null>
  countTokensSince(userId: string, since: Date): Promise<number>
  createToken(token: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void>
  findToken(tokenHash: string): Promise<ResetTokenRecord | null>
  // All or nothing: spends the token (only if still unused), spends the account's other open
  // tokens, writes the password and bumps the session version so older logins stop working.
  // False when the token had already been spent (two tabs submitting at once).
  resetPassword(input: { tokenId: string; userId: string; passwordHash: string }): Promise<boolean>
}
