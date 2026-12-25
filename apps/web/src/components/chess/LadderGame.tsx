'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { isBotRung, type LadderPlace, type TrailProgress } from '@chess-openings/domain'
import { placeHref } from '@/lib/ladder'
import { browserSessionStorage } from '@/lib/pending-completion'
import { clearSavedGame } from '@/lib/saved-game'
import type { PlayBackLink } from '@/lib/sparring'
import SparringBoard from './SparringBoard'

interface LadderGameProps {
  back: PlayBackLink
  guest: boolean
  userName: string | null
  trail: TrailProgress | null
}

// The games page without a game in its address: the student's rung, or the list of opponents
// (`lobby`) past Bento. Saving a game makes the server send this page again, with the new rung: it
// keeps what it opened with, so the end of the game stays on the screen.
export function PlayHome({ place, lobby, ...game }: LadderGameProps & { place: LadderPlace | null; lobby: ReactNode }) {
  const [opened] = useState(place)
  const shown = lobby ? opened : place
  return shown ? <LadderGame place={opened ?? shown} {...game} /> : lobby
}

// The games against Bento, one after the other on the same page: each one starts from the rung the
// last one left the student on. Past Bento, the page is the one with the list of opponents.
function LadderGame({ place: opened, back, guest, userName, trail }: LadderGameProps & { place: LadderPlace }) {
  const router = useRouter()
  const [{ place, round }, setGame] = useState({ place: opened, round: 0 })

  const again = (next: LadderPlace) => {
    if (!isBotRung(next.rung)) return router.push(placeHref(next, 'white', back))
    clearSavedGame(browserSessionStorage())
    setGame({ place: next, round: round + 1 })
  }

  return (
    <SparringBoard
      key={round}
      address={`ladder:${place.key}`}
      startFen={place.startFen}
      player="white"
      level={place.level}
      lessonId={null}
      back={back}
      lessonTitle={null}
      guest={guest}
      userName={userName}
      trail={trail}
      ladder={{ place, onAgain: again, isFirst: round === 0 }}
    />
  )
}
