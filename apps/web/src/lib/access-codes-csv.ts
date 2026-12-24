import { csv } from './csv'

// The CSV the admin hands to a creator: one code per row, ready for a mail merge or for the
// creator's checkout to deliver. The link already carries the code, so the buyer only clicks.
export interface CsvAccessCode {
  code: string
  maxUses: number
  usedCount: number
  expiresAt: string | null
  note: string | null
}

const HEADER = ['codigo', 'link', 'usos_feitos', 'usos_maximos', 'vence_em', 'nota']

export function redeemLink(origin: string, code: string): string {
  return `${origin.replace(/\/$/, '')}/resgatar?codigo=${encodeURIComponent(code)}`
}

export function accessCodesCsv(codes: readonly CsvAccessCode[], origin: string): string {
  const rows = codes.map((c) => [c.code, redeemLink(origin, c.code), c.usedCount, c.maxUses, c.expiresAt?.slice(0, 10) ?? null, c.note])
  return csv([HEADER, ...rows])
}
