import { createPageTurnGate, type PageTurnRequest, type PageTurnTrigger } from './sound-cues'
import { readSavedSoundSetting, sounds, userHasTouched } from './sound'

// The page-turn of the shelves' books: a book opening under the pointer, the keyboard focus or a
// first tap. One listener on the row, delegated to its `.shelf-book`s (the landing's clones
// included). The rules of when it may play are in sound-cues.ts; `isAutomatic` tells whether the
// row is moving by itself, so a book sliding under a still pointer stays silent.
export function listenForPageTurns(
  row: HTMLElement,
  { place, isAutomatic = () => false }: { place: PageTurnRequest['place']; isAutomatic?: () => boolean },
) {
  const gate = createPageTurnGate()
  let hovered: Element | null = null

  const turn = (trigger: PageTurnTrigger) => {
    const allowed = gate.allow({
      trigger,
      now: performance.now(),
      automatic: trigger === 'hover' && isAutomatic(),
      interacted: userHasTouched(),
      savedSetting: readSavedSoundSetting(),
      place,
    })
    if (allowed) sounds.pageTurn()
  }

  const onPointerOver = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const book = (e.target as Element).closest('.shelf-book')
    if (book === hovered) return
    hovered = book
    if (book) turn('hover')
  }
  const onPointerLeave = () => {
    hovered = null
  }
  // Only the keyboard's focus opens a book (a click's focus is not :focus-visible).
  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as Element
    if (target.closest('.shelf-book') && target.matches(':focus-visible')) turn('focus')
  }

  row.addEventListener('pointerover', onPointerOver)
  row.addEventListener('pointerleave', onPointerLeave)
  row.addEventListener('focusin', onFocusIn)
  return {
    // A first tap opened a book.
    tapped: () => turn('tap'),
    stop: () => {
      row.removeEventListener('pointerover', onPointerOver)
      row.removeEventListener('pointerleave', onPointerLeave)
      row.removeEventListener('focusin', onFocusIn)
    },
  }
}
