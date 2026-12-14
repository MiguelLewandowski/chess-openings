import { describe, it, expect } from 'vitest'
import { RequestPasswordReset } from '../RequestPasswordReset'
import { ResetPassword, InvalidResetTokenError, PasswordTooShortError } from '../ResetPassword'
import { PASSWORD_RESET_TTL_MS, passwordResetEmail } from '../../entities/PasswordReset'
import type { IPasswordResetRepository, ResetTokenRecord } from '../../repositories/IPasswordResetRepository'
import type { IMailer, MailMessage } from '../../services/IMailer'
import type { ISecretTokens } from '../../services/ISecretTokens'
import type { IPasswordHasher } from '../../services/IPasswordHasher'

const NOW = new Date('2026-12-14T15:00:00Z')

function fakes() {
  const users = [
    { id: 'ana', email: 'ana@example.com', name: 'Ana' },
    { id: 'guest', email: 'visitante-1@visitante.invalid', name: 'Visitante' },
  ]
  const tokens: (ResetTokenRecord & { tokenHash: string; createdAt: Date })[] = []
  const passwords: Record<string, string> = {}
  const sessionVersions: Record<string, number> = {}
  const outbox: MailMessage[] = []
  let counter = 0

  const repo: IPasswordResetRepository = {
    findUserByEmail: async (email) => users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null,
    countTokensSince: async (userId, since) => tokens.filter((t) => t.userId === userId && t.createdAt >= since).length,
    createToken: async ({ userId, tokenHash, expiresAt }) => {
      tokens.push({ id: `t${tokens.length}`, userId, tokenHash, expiresAt, usedAt: null, createdAt: NOW })
    },
    findToken: async (tokenHash) => tokens.find((t) => t.tokenHash === tokenHash) ?? null,
    resetPassword: async ({ tokenId, userId, passwordHash }) => {
      const token = tokens.find((t) => t.id === tokenId)
      if (!token || token.usedAt) return false
      for (const t of tokens) if (t.userId === userId && !t.usedAt) t.usedAt = NOW
      passwords[userId] = passwordHash
      sessionVersions[userId] = (sessionVersions[userId] ?? 0) + 1
      return true
    },
  }
  const secrets: ISecretTokens = {
    generate: () => `secret-${++counter}`,
    hash: (token) => `sha:${token}`,
  }
  const mailer: IMailer = { send: async (mail) => void outbox.push(mail) }
  const hasher: IPasswordHasher = { hash: async (p) => `bcrypt:${p}` }

  const request = new RequestPasswordReset(repo, secrets, mailer, () => NOW)
  const reset = new ResetPassword(repo, secrets, hasher, () => NOW)
  return { request, reset, tokens, outbox, passwords, sessionVersions }
}

const ask = (email: string) => ({ email, language: 'pt' as const, resetUrlBase: 'https://casaphilidor.com' })

describe('RequestPasswordReset', () => {
  it('stores only the hash of a fresh token, valid for one hour, and mails the link', async () => {
    const { request, tokens, outbox } = fakes()
    await request.execute(ask('ana@example.com'))

    expect(tokens).toHaveLength(1)
    expect(tokens[0].tokenHash).toBe('sha:secret-1')
    expect(tokens[0].expiresAt.getTime() - NOW.getTime()).toBe(PASSWORD_RESET_TTL_MS)
    expect(PASSWORD_RESET_TTL_MS).toBe(60 * 60 * 1000)
    expect(outbox).toHaveLength(1)
    expect(outbox[0].to).toBe('ana@example.com')
    expect(outbox[0].text).toContain('https://casaphilidor.com/redefinir-senha?token=secret-1')
  })

  it('does nothing, silently, for an unknown e-mail or a guest', async () => {
    const { request, tokens, outbox } = fakes()
    await expect(request.execute(ask('ninguem@example.com'))).resolves.toBeUndefined()
    await expect(request.execute(ask('visitante-1@visitante.invalid'))).resolves.toBeUndefined()
    expect(tokens).toEqual([])
    expect(outbox).toEqual([])
  })

  it('stops mailing the same account after three requests in an hour', async () => {
    const { request, outbox } = fakes()
    for (let i = 0; i < 5; i++) await request.execute(ask('ana@example.com'))
    expect(outbox).toHaveLength(3)
  })
})

describe('ResetPassword', () => {
  it('sets the new password, spends the token and bumps the session version', async () => {
    const { request, reset, passwords, sessionVersions, tokens } = fakes()
    await request.execute(ask('ana@example.com'))

    await reset.execute({ token: 'secret-1', newPassword: 'novaSenha123' })

    expect(passwords.ana).toBe('bcrypt:novaSenha123')
    expect(sessionVersions.ana).toBe(1)
    expect(tokens[0].usedAt).not.toBeNull()
  })

  it('refuses a token used before', async () => {
    const { request, reset } = fakes()
    await request.execute(ask('ana@example.com'))
    await reset.execute({ token: 'secret-1', newPassword: 'novaSenha123' })

    await expect(reset.execute({ token: 'secret-1', newPassword: 'b'.repeat(12) })).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    )
  })

  it('spends every other open token of the account too', async () => {
    const { request, reset } = fakes()
    await request.execute(ask('ana@example.com'))
    await request.execute(ask('ana@example.com'))
    await reset.execute({ token: 'secret-2', newPassword: 'novaSenha123' })

    await expect(reset.execute({ token: 'secret-1', newPassword: 'b'.repeat(12) })).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    )
  })

  it('refuses an unknown or expired token', async () => {
    const { request, reset, tokens } = fakes()
    await expect(reset.execute({ token: 'inventado', newPassword: 'novaSenha123' })).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    )

    await request.execute(ask('ana@example.com'))
    tokens[0].expiresAt = new Date(NOW.getTime() - 1)
    await expect(reset.execute({ token: 'secret-1', newPassword: 'novaSenha123' })).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    )
  })

  it('refuses a password shorter than 8 characters before touching the token', async () => {
    const { request, reset, tokens } = fakes()
    await request.execute(ask('ana@example.com'))
    await expect(reset.execute({ token: 'secret-1', newPassword: 'curta' })).rejects.toBeInstanceOf(PasswordTooShortError)
    expect(tokens[0].usedAt).toBeNull()
  })
})

describe('passwordResetEmail', () => {
  it.each(['pt', 'en', 'es'] as const)('writes a short message with the link in %s', (language) => {
    const mail = passwordResetEmail(language, { name: 'Ana', link: 'https://x/redefinir-senha?token=abc' })
    expect(mail.subject.length).toBeGreaterThan(5)
    expect(mail.text).toContain('Ana')
    expect(mail.text).toContain('https://x/redefinir-senha?token=abc')
  })

  it('greets without a name when there is none', () => {
    expect(passwordResetEmail('pt', { name: null, link: 'L' }).text.startsWith('Olá,\n')).toBe(true)
  })
})
