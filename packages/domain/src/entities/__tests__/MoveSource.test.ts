import { describe, expect, it } from 'vitest'
import { SOURCE_QUOTE_MAX_LENGTH, SOURCE_URL_MAX_LENGTH, parseMoveSource, readSourceTag, videoMinute, writeSourceTag, type MoveSource } from '../MoveSource'

const URL_ = 'https://video.exemplo.com/watch?v=abc'
const inside = (tag: string) => tag.slice('[%src '.length, -1)

describe('readSourceTag', () => {
  it('should read the video, the second and the sentence, and be null without the tag', () => {
    expect(readSourceTag(`${URL_} 246 "O bispo mira o peão."`)).toEqual({ url: URL_, start: 246, quote: 'O bispo mira o peão.' })
    expect(readSourceTag(`${URL_} 0`)).toEqual({ url: URL_, start: 0 })
    expect(readSourceTag(undefined)).toBeNull()
  })

  it('should read a tag broken in lines, as PGN files are', () => {
    expect(readSourceTag(`${URL_}\n246 "O bispo\nmira o peão."`)).toEqual({ url: URL_, start: 246, quote: 'O bispo mira o peão.' })
  })

  it('should refuse a tag it cannot read whole', () => {
    for (const tag of ['', URL_, '246', `${URL_} 4:06`, `${URL_} -1`, `${URL_} 1.5`, `${URL_} 246 sem aspas`, `${URL_} 246 "sem fim`, `${URL_} 1 "a" ${URL_} 2 "b"`]) {
      expect(() => readSourceTag(tag), tag).toThrow('escreva o endereço')
    }
  })

  it('should refuse an address that is not a plain https one', () => {
    expect(() => readSourceTag('http://video.exemplo.com/a 1')).toThrow('https://')
    expect(() => readSourceTag('javascript:alert(1) 1')).toThrow('https://')
    expect(() => readSourceTag('video.exemplo.com/a 1')).toThrow('não é válido')
    expect(() => readSourceTag('https://ana:segredo@video.exemplo.com/a 1')).toThrow('usuário e senha')
  })

  it('should refuse what is longer than the limits, and take what is on them', () => {
    const address = `https://video.exemplo.com/${'a'.repeat(SOURCE_URL_MAX_LENGTH - 26)}`
    expect(readSourceTag(`${address} 1 "${'b'.repeat(SOURCE_QUOTE_MAX_LENGTH)}"`)).toMatchObject({ url: address })
    expect(() => readSourceTag(`${address}a 1`)).toThrow('301 letras')
    expect(() => readSourceTag(`${URL_} 1 "${'b'.repeat(SOURCE_QUOTE_MAX_LENGTH + 1)}"`)).toThrow('161 letras')
  })
})

describe('writeSourceTag', () => {
  it('should come back the same, whatever the sentence and the address have in them', () => {
    const quotes = ['O "bispo bom" [o de d3] {e só ele}', '100% certo, 100%25 certo, 50%', 'barra \\ e / e \\"', 'ação: é; “x” … e', "d'água"]
    const urls = [URL_, `${URL_}&t=%5B1%5D#cap`, 'https://video.exemplo.com/lista[1]/{a}?q={b}&r="c"']
    for (const quote of quotes) {
      for (const url of urls) {
        const read = readSourceTag(`${url} 246`) as MoveSource
        const source = { ...read, quote }
        const tag = writeSourceTag(source)
        expect(inside(tag)).not.toMatch(/[\]}]/)
        expect(readSourceTag(inside(tag))).toEqual(source)
      }
    }
  })
})

describe('parseMoveSource', () => {
  it('should take a stored source and refuse anything else', () => {
    const source = { url: URL_, start: 246, quote: 'Uma "frase".' }
    expect(parseMoveSource(source)).toEqual(source)
    expect(parseMoveSource({ url: URL_, start: 246 })).toEqual({ url: URL_, start: 246 })
    for (const value of [null, undefined, 'x', {}, { url: URL_ }, { url: URL_, start: '246' }, { url: URL_, start: 1.5 }, { url: 'javascript:alert(1)', start: 1 }, { ...source, quote: 3 }]) {
      expect(parseMoveSource(value)).toBeNull()
    }
  })
})

describe('videoMinute', () => {
  it('should write the time as a player does', () => {
    expect([0, 6, 246, 3599, 3600, 3735].map(videoMinute)).toEqual(['0:00', '0:06', '4:06', '59:59', '1:00:00', '1:02:15'])
  })
})
