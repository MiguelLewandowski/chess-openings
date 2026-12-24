export interface OwnAccount {
  id: string
  email: string
  role: 'STUDENT' | 'TEACHER' | 'ADMIN'
  passwordHash: string | null
}

export interface IAccountRepository {
  find(userId: string): Promise<OwnAccount | null>
  // Deletes the account and every row about the person. False, with nothing deleted, when other
  // people's data hangs from it (access codes it created, a class it teaches).
  delete(userId: string): Promise<boolean>
}
