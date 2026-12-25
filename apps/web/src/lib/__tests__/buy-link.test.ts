import { describe, expect, it } from 'vitest'
import { buyLink, linkLabel, withSource } from '../buy-link'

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

describe('withSource', () => {
  const link = buyLink('https://loja.exemplo.com/curso', 'fim')

  it('tells the shop where the visit began', () => {
    const { searchParams } = new URL(withSource(link, 'youtube'))
    expect(searchParams.get('sck')).toBe('casaphilidor_fim_youtube')
    expect(searchParams.get('utm_medium')).toBe('youtube')
    expect(searchParams.get('src')).toBe('casaphilidor')
  })

  it('changes nothing without an origin, nor what the author wrote', () => {
    expect(withSource(link, 'direct')).toBe(link)
    const { searchParams } = new URL(withSource(buyLink('https://loja.exemplo.com/curso?sck=canal&utm_medium=video', 'fim'), 'youtube'))
    expect([searchParams.get('sck'), searchParams.get('utm_medium')]).toEqual(['canal', 'video'])
  })
})

describe('linkLabel', () => {
  it('shows the address without protocol, www or a closing slash', () => {
    expect(linkLabel('https://www.exemplo.com/')).toBe('exemplo.com')
    expect(linkLabel('https://exemplo.com/professor/')).toBe('exemplo.com/professor')
  })
})
