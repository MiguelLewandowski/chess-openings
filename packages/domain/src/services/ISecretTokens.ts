// Random one-time secrets (e.g. a password reset link) and the one-way hash stored in their place.
export interface ISecretTokens {
  generate(): string
  hash(token: string): string
}
