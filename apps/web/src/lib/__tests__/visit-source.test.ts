import { describe, expect, it } from 'vitest'
import { visitSource } from '../visit-source'

const from = (referrer: string, search = '') => visitSource({ referrer, search, host: 'casaphilidor.com' })

describe('visitSource', () => {
  it('names the site of the page before, apps included', () => {
    expect(from('https://m.youtube.com/watch?v=abc')).toBe('youtube')
    expect(from('https://youtu.be/abc')).toBe('youtube')
    expect(from('android-app://com.whatsapp/')).toBe('whatsapp')
    expect(from('https://l.instagram.com/')).toBe('instagram')
    expect(from('https://www.google.com.br/')).toBe('search')
    expect(from('https://t.co/xyz')).toBe('social')
    expect(from('https://lichess.org/study/abc')).toBe('chess')
    expect(from('https://www.chess.com/')).toBe('chess')
  })

  it('believes the link first', () => {
    expect(from('https://www.google.com/', '?utm_source=youtube&utm_medium=video')).toBe('youtube')
    expect(from('', '?utm_source=Whats')).toBe('other')
  })

  it('takes the short form, for who comes from the app of the video with no page before', () => {
    expect(from('', '?de=youtube')).toBe('youtube')
    expect(from('https://www.google.com/', '?de=whatsapp')).toBe('whatsapp')
    expect(from('', '?de=trilha')).toBe('direct')
    expect(from('', '?de=youtube&utm_source=instagram')).toBe('instagram')
  })

  it('is direct without a page before, or coming from the site itself', () => {
    expect(from('')).toBe('direct')
    expect(from('https://casaphilidor.com/quiz')).toBe('direct')
    expect(from('not an address')).toBe('direct')
  })

  it('never says more than one word of the list', () => {
    expect(from('https://blog-do-fulano.com.br/post?id=1')).toBe('other')
  })
})
