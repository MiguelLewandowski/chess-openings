import { describe, it, expect } from 'vitest'
import { accessCodesCsv, redeemLink } from '../access-codes-csv'

describe('redeemLink', () => {
  it('points to the redeem page with the code', () => {
    expect(redeemLink('https://app.example/', 'ABCD-EFGH-JKMN')).toBe('https://app.example/resgatar?codigo=ABCD-EFGH-JKMN')
  })
})

describe('accessCodesCsv', () => {
  it('writes a header and one row per code, with the link', () => {
    const csv = accessCodesCsv(
      [{ code: 'ABCD-EFGH-JKMN', maxUses: 1, usedCount: 0, expiresAt: '2027-01-31T23:59:59.000Z', note: 'lote Gumroad' }],
      'https://app.example',
    )
    expect(csv).toBe(
      'codigo,link,usos_feitos,usos_maximos,vence_em,nota\r\n' +
        'ABCD-EFGH-JKMN,https://app.example/resgatar?codigo=ABCD-EFGH-JKMN,0,1,2027-01-31,lote Gumroad\r\n',
    )
  })

  it('quotes a note with commas or quotes, and leaves the date empty without one', () => {
    const csv = accessCodesCsv([{ code: 'A', maxUses: 2, usedCount: 1, expiresAt: null, note: 'lote "X", dezembro' }], 'https://a.b')
    expect(csv.split('\r\n')[1]).toBe('A,https://a.b/resgatar?codigo=A,1,2,,"lote ""X"", dezembro"')
  })

  it('defuses a note that a spreadsheet would run as a formula', () => {
    const csv = accessCodesCsv([{ code: 'A', maxUses: 1, usedCount: 0, expiresAt: null, note: '=HYPERLINK("x")' }], 'https://a.b')
    expect(csv.split('\r\n')[1].endsWith(`"'=HYPERLINK(""x"")"`)).toBe(true)
  })
})
