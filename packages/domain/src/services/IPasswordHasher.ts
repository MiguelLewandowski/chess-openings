export interface IPasswordHasher {
  hash(password: string): Promise<string>
}

export interface IPasswordVerifier {
  matches(password: string, passwordHash: string): Promise<boolean>
}
