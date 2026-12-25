import { describe, expect, it } from 'vitest'
import { PLAYER_ORIGINS, lessonVideo } from '../lesson-video'

const ID = 'aaaaaaaaa-_'

describe('lessonVideo', () => {
  it('opens a YouTube video at its second, from any of the site’s addresses', () => {
    const addresses = [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://m.youtube.com/watch?app=desktop&v=${ID}&t=10s`,
      `https://youtu.be/${ID}?si=xyz`,
      `https://www.youtube.com/live/${ID}`,
      `https://youtube.com/shorts/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
    ]
    for (const url of addresses) {
      expect(lessonVideo({ url, start: 246 }), url).toEqual({
        player: `https://www.youtube-nocookie.com/embed/${ID}?start=246&autoplay=1&playsinline=1&rel=0`,
        page: `https://www.youtube.com/watch?v=${ID}&t=246s`,
        site: 'YouTube',
      })
    }
  })

  it('opens a Vimeo video at its second, unlisted ones included', () => {
    expect(lessonVideo({ url: 'https://vimeo.com/123456', start: 5 })).toEqual({
      player: 'https://player.vimeo.com/video/123456?autoplay=1&dnt=1#t=5s',
      page: 'https://vimeo.com/123456#t=5s',
      site: 'Vimeo',
    })
    const unlisted = 'https://player.vimeo.com/video/123456?h=ab12&autoplay=1&dnt=1#t=5s'
    expect(lessonVideo({ url: 'https://vimeo.com/123456/ab12', start: 5 }).player).toBe(unlisted)
    expect(lessonVideo({ url: 'https://player.vimeo.com/video/123456?h=ab12', start: 5 }).player).toBe(unlisted)
  })

  it('sends every other address to a tab of its own, as it was written', () => {
    const others = [
      'https://video.exemplo.com/watch?v=abc',
      'https://youtube.com.exemplo.com/watch?v=aaaaaaaaaaa',
      'https://www.youtube.com/@professor',
      'https://www.youtube.com/watch?v=curto',
      'https://vimeo.com/channels/exemplo',
    ]
    for (const url of others) expect(lessonVideo({ url, start: 5 }), url).toEqual({ player: null, page: url, site: null })
  })

  it('frames nothing outside the origins the content policy allows', () => {
    for (const url of [`https://youtu.be/${ID}`, 'https://vimeo.com/1']) {
      expect(PLAYER_ORIGINS).toContain(new URL(lessonVideo({ url, start: 0 }).player!).origin)
    }
  })
})
