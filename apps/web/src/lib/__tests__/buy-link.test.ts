import { describe, expect, it } from 'vitest'
import { buyLink, linkLabel } from '../buy-link'

describe('buyLink', () => {
  it('says where the visitor came from', () => {
    expect(buyLink('https://loja.exemplo.com/curso', 'licao')).toBe(
      'https://loja.exemplo.com/curso?src=casaphilidor&sck=casaphilidor_licao&utm_source=casaphilidor&utm_content=licao',
    )
  })

  it("keeps the address's own parameters, the author's origin included", () => {
    const link = new URL(buyLink('https://loja.exemplo.com/curso?off=abc&src=canal', 'curso'))
    expect(link.searchParams.get('off')).toBe('abc')
    expect(link.searchParams.getAll('src')).toEqual(['canal'])
    expect(link.searchParams.get('sck')).toBe('casaphilidor_curso')
  })
})

describe('linkLabel', () => {
  it('shows the address without protocol, www or a closing slash', () => {
    expect(linkLabel('https://www.exemplo.com/')).toBe('exemplo.com')
    expect(linkLabel('https://exemplo.com/professor/')).toBe('exemplo.com/professor')
  })
})
