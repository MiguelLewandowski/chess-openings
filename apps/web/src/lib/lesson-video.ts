import type { MoveSource } from '@chess-openings/domain'

// What a teacher's video needs to open at its minute. Only YouTube and Vimeo have a player that
// opens inside the lesson; any other address is a link.
export interface LessonVideo {
  // The address of the player, already at the second; null when the video opens in another tab.
  player: string | null
  // The page of the video, at the second where the site's address can say it.
  page: string
  // The site's name, for the link that leaves; null when the address says nothing better.
  site: 'YouTube' | 'Vimeo' | null
}

// The only origins the page may frame (see security-headers).
export const PLAYER_ORIGINS = ['https://www.youtube-nocookie.com', 'https://player.vimeo.com']

export function lessonVideo({ url: address, start }: MoveSource): LessonVideo {
  const url = new URL(address)
  const youtube = youtubeId(url)
  if (youtube) {
    return {
      // playsinline: on an iPhone the video would leave the page and hide the board.
      player: `https://www.youtube-nocookie.com/embed/${youtube}?start=${start}&autoplay=1&playsinline=1&rel=0`,
      page: `https://www.youtube.com/watch?v=${youtube}&t=${start}s`,
      site: 'YouTube',
    }
  }
  const vimeo = vimeoId(url)
  if (vimeo) {
    const [id, key] = vimeo
    return {
      // dnt: the player keeps no cookie of the visit. `h` opens a video that is not listed.
      player: `https://player.vimeo.com/video/${id}?${key ? `h=${key}&` : ''}autoplay=1&dnt=1#t=${start}s`,
      page: `https://vimeo.com/${id}${key ? `/${key}` : ''}#t=${start}s`,
      site: 'Vimeo',
    }
  }
  return { player: null, page: address, site: null }
}

const hostOf = (url: URL): string => url.hostname.replace(/^(?:www|m|music)\./, '')

function youtubeId(url: URL): string | null {
  const host = hostOf(url)
  const [first, second] = url.pathname.split('/').filter(Boolean)
  const id =
    host === 'youtu.be'
      ? first
      : host !== 'youtube.com' && host !== 'youtube-nocookie.com'
        ? null
        : first === 'watch'
          ? url.searchParams.get('v')
          : ['embed', 'live', 'shorts', 'v'].includes(first)
            ? second
            : null
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

function vimeoId(url: URL): [id: string, key: string | null] | null {
  const host = hostOf(url)
  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null
  const [, id, key] = /^\/(?:video\/)?(\d+)(?:\/(\w+))?\/?$/.exec(url.pathname) ?? []
  if (!id) return null
  const hash = key ?? url.searchParams.get('h')
  return [id, hash && /^\w+$/.test(hash) ? hash : null]
}
